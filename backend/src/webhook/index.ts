// WhatsApp webhook: Meta's verification handshake (GET) and signed event delivery (POST),
// plus Twilio sandbox deliveries (form-encoded POST signed with X-Twilio-Signature).
// Inbound messages drive the farmer conversation (sign-up, replies, STOP); delivery receipts
// update the alert's status on the dashboard.
import { createHmac, timingSafeEqual } from "node:crypto";
import { SSMClient, GetParameterCommand } from "@aws-sdk/client-ssm";
import { DynamoDBClient, ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { converse, type Effect, type Farmer, type Inbound } from "./conversation.ts";

const ssm = new SSMClient({});
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});
const cache = new Map<string, string>();
const INBOX_TTL_DAYS = 30;
const SORRY = "माफ़ कीजिए, कुछ गड़बड़ हुई। कृपया थोड़ी देर बाद दोबारा भेजें।";
// Delivery only moves forward: a late "sent" receipt must not overwrite "read".
const DELIVERY_RANK: Record<string, number> = { queued: 0, accepted: 0, sent: 1, delivered: 2, read: 3 };

async function param(name: string): Promise<string> {
  if (!cache.has(name)) {
    const out = await ssm.send(
      new GetParameterCommand({ Name: `${process.env.SSM_PREFIX}/${name}`, WithDecryption: true }),
    );
    cache.set(name, out.Parameter!.Value!);
  }
  return cache.get(name)!;
}

/** Meta signs the raw body with the app secret: X-Hub-Signature-256: sha256=<hex>. */
export function validSignature(rawBody: Buffer, header: string | undefined, appSecret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", appSecret).update(rawBody).digest("hex"));
  const given = Buffer.from(header.slice("sha256=".length));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Twilio signs the full request URL plus the POST params sorted by name: base64(HMAC-SHA1(authToken)). */
export function validTwilioSignature(
  url: string, params: URLSearchParams, header: string | undefined, authToken: string,
): boolean {
  if (!header) return false;
  const sorted = [...params].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const signed = url + sorted.map(([k, v]) => k + v).join("");
  const expected = Buffer.from(createHmac("sha1", authToken).update(signed).digest("base64"));
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** The URL Twilio called; it must match the one pasted into the Twilio console exactly. */
function requestUrl(event: APIGatewayProxyEventV2): string {
  const qs = event.rawQueryString ? `?${event.rawQueryString}` : "";
  return `https://${event.requestContext.domainName}${event.rawPath}${qs}`;
}

/** "whatsapp:+919876543210" -> "919876543210", the same shape Meta sends and the Farmers table stores. */
const bareNumber = (addr: string | null) => addr?.replace(/^whatsapp:/, "").replace(/^\+/, "") ?? null;

/** Store an event once; returns false if the provider already delivered it (duplicate). */
async function recordOnce(eventKey: string, payload: Record<string, unknown>): Promise<boolean> {
  try {
    await ddb.send(new PutCommand({
      TableName: process.env.INBOX_TABLE,
      Item: { eventKey, ...payload, expiresAt: Math.floor(Date.now() / 1000) + INBOX_TTL_DAYS * 86400 },
      ConditionExpression: "attribute_not_exists(eventKey)",
    }));
    return true;
  } catch (e) {
    if (e instanceof ConditionalCheckFailedException) return false;
    throw e;
  }
}

async function findFarmer(phone: string): Promise<Farmer | null> {
  const out = await ddb.send(new QueryCommand({
    TableName: process.env.FARMERS_TABLE, IndexName: "byPhone",
    KeyConditionExpression: "phone = :p", ExpressionAttributeValues: { ":p": phone }, Limit: 1,
  }));
  return (out.Items?.[0] as Farmer | undefined) ?? null;
}

async function applyEffects(effects: Effect[]): Promise<void> {
  const at = new Date().toISOString();
  for (const e of effects) {
    if (e.kind === "saveFarmer") {
      await ddb.send(new PutCommand({ TableName: process.env.FARMERS_TABLE, Item: e.farmer }));
    } else if (e.kind === "createField") {
      await ddb.send(new PutCommand({ TableName: process.env.FIELDS_TABLE, Item: e.field }));
    } else {
      await ddb.send(new UpdateCommand({
        TableName: process.env.DECISIONS_TABLE, Key: { fieldId: e.fieldId, nightDate: e.nightDate },
        UpdateExpression: "SET #a = :v, #t = :t", ConditionExpression: "attribute_exists(fieldId)",
        ExpressionAttributeNames: { "#a": e.attribute, "#t": `${e.attribute}At` },
        ExpressionAttributeValues: { ":v": e.value, ":t": at },
      }));
    }
  }
}

/** Run one inbound message through the conversation; returns the reply text. Never throws. */
async function conversation(phone: string, msg: Inbound): Promise<string> {
  try {
    const { reply, effects } = converse(await findFarmer(phone), phone, msg, new Date());
    await applyEffects(effects);
    return reply;
  } catch (e) {
    console.error("conversation failed", e);
    return SORRY;
  }
}

/** Mirror a provider's delivery receipt onto the decision that sent the message. */
async function updateDelivery(messageId: string, status: string): Promise<void> {
  const failed = status === "failed" || status === "undelivered";
  if (!failed && DELIVERY_RANK[status] === undefined) return;
  const out = await ddb.send(new QueryCommand({
    TableName: process.env.DECISIONS_TABLE, IndexName: "byMessage",
    KeyConditionExpression: "messageId = :m", ExpressionAttributeValues: { ":m": messageId },
  }));
  for (const item of out.Items ?? []) {
    const current = DELIVERY_RANK[String(item.delivery)] ?? -1;
    if (failed ? current >= DELIVERY_RANK.delivered : DELIVERY_RANK[status] <= current) continue;
    await ddb.send(new UpdateCommand({
      TableName: process.env.DECISIONS_TABLE, Key: { fieldId: item.fieldId, nightDate: item.nightDate },
      UpdateExpression: "SET delivery = :d, deliveryAt = :t",
      ExpressionAttributeValues: { ":d": failed ? "FAILED" : status, ":t": new Date().toISOString() },
    }));
  }
}

async function sendMeta(to: string, body: string): Promise<void> {
  const url = `https://graph.facebook.com/${process.env.GRAPH_API_VERSION ?? "v23.0"}/${await param("phone-number-id")}/messages`;
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${await param("token")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "text", text: { body } }),
  });
  if (!res.ok) console.error("meta reply failed", res.status, (await res.text()).slice(0, 300));
}

/**
 * Replies go out through the Messages API rather than as TwiML on the webhook response:
 * Twilio's free trial ignores TwiML replies on WhatsApp, and the API works on trial and paid alike.
 */
async function sendTwilio(to: string, body: string): Promise<void> {
  const sid = await param("twilio-account-sid");
  const from = "whatsapp:" + (await param("twilio-from")).replace(/^whatsapp:/, "");
  const auth = Buffer.from(`${sid}:${await param("twilio-auth-token")}`).toString("base64");
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ From: from, To: `whatsapp:+${to.replace(/^\+/, "")}`, Body: body }).toString(),
  });
  if (!res.ok) console.error("twilio reply failed", res.status, (await res.text()).slice(0, 300));
}

async function handleTwilio(event: APIGatewayProxyEventV2, raw: Buffer): Promise<APIGatewayProxyResultV2> {
  const p = new URLSearchParams(raw.toString("utf8"));
  const signature = event.headers["x-twilio-signature"];
  if (!validTwilioSignature(requestUrl(event), p, signature, await param("twilio-auth-token"))) {
    console.warn("rejected twilio webhook: bad signature");
    return { statusCode: 401, body: "bad signature" };
  }

  const sid = p.get("MessageSid") ?? p.get("SmsSid") ?? "";
  const receivedAt = new Date().toISOString();
  if (p.has("Body") || p.get("SmsStatus") === "received") {
    // Inbound farmer message: sign-up steps, replies "1"/"2", STOP.
    const lat = p.get("Latitude");
    const lon = p.get("Longitude");
    const from = p.get("WaId") ?? bareNumber(p.get("From")) ?? "";
    const msg: Inbound = {
      text: p.get("Body") || null,
      location: lat && lon ? { latitude: Number(lat), longitude: Number(lon) } : null,
    };
    const fresh = await recordOnce(`msg#${sid}`, {
      kind: "message", from, type: p.get("MessageType") ?? (lat ? "location" : "text"), ...msg, receivedAt,
    });
    console.log(fresh ? "message" : "duplicate message", sid);
    if (fresh && from) await sendTwilio(from, await conversation(from, msg));
  } else {
    // Status callback for a message we sent: queued -> sent -> delivered -> read (or failed/undelivered).
    const status = p.get("MessageStatus") ?? p.get("SmsStatus") ?? "unknown";
    const code = p.get("ErrorCode");
    const fresh = await recordOnce(`status#${sid}#${status}`, {
      kind: "status", messageId: sid, status, recipient: bareNumber(p.get("To")),
      errors: code ? [{ code, message: p.get("ErrorMessage") }] : null, receivedAt,
    });
    console.log(fresh ? "status" : "duplicate status", sid, status);
    if (fresh) await updateDelivery(sid, status).catch((e) => console.error("delivery update failed", e));
  }
  // Empty TwiML: acknowledge; any reply was already sent through the API.
  return { statusCode: 200, headers: { "content-type": "text/xml" }, body: "<Response/>" };
}

export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  if (event.requestContext.http.method === "GET") {
    const q = event.queryStringParameters ?? {};
    if (q["hub.mode"] === "subscribe" && q["hub.verify_token"] === (await param("verify-token"))) {
      return { statusCode: 200, body: q["hub.challenge"] ?? "" };
    }
    return { statusCode: 403, body: "forbidden" };
  }

  const raw = Buffer.from(event.body ?? "", event.isBase64Encoded ? "base64" : "utf8");
  if (event.headers["x-twilio-signature"]) return handleTwilio(event, raw);

  if (!validSignature(raw, event.headers["x-hub-signature-256"], await param("app-secret"))) {
    console.warn("rejected webhook: bad signature");
    return { statusCode: 401, body: "bad signature" };
  }

  const body = JSON.parse(raw.toString("utf8"));
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value ?? {};
      for (const m of value.messages ?? []) {
        // Inbound farmer message: sign-up steps, replies "1"/"2", STOP.
        const msg: Inbound = {
          text: m.text?.body ?? null,
          location: m.location ? { latitude: Number(m.location.latitude), longitude: Number(m.location.longitude) } : null,
        };
        const fresh = await recordOnce(`msg#${m.id}`, {
          kind: "message", from: m.from, type: m.type, ...msg, receivedAt: new Date().toISOString(),
        });
        console.log(fresh ? "message" : "duplicate message", m.id, m.type);
        if (fresh) await sendMeta(m.from, await conversation(m.from, msg));
      }
      for (const s of value.statuses ?? []) {
        // Delivery receipt for a message we sent: sent -> delivered -> read (or failed).
        const fresh = await recordOnce(`status#${s.id}#${s.status}`, {
          kind: "status", messageId: s.id, status: s.status, recipient: s.recipient_id,
          errors: s.errors ?? null, receivedAt: new Date().toISOString(),
        });
        console.log(fresh ? "status" : "duplicate status", s.id, s.status);
        if (fresh) await updateDelivery(s.id, s.status).catch((e) => console.error("delivery update failed", e));
      }
    }
  }
  return { statusCode: 200, body: "ok" }; // always 200 quickly, or Meta retries
}
