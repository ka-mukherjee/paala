// WhatsApp webhook: Meta's verification handshake (GET) and signed event delivery (POST),
// plus Twilio sandbox deliveries (form-encoded POST signed with X-Twilio-Signature).
import { createHmac, timingSafeEqual } from "node:crypto";
import { SSMClient, GetParameterCommand } from "@aws-sdk/client-ssm";
import { DynamoDBClient, ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";

const ssm = new SSMClient({});
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const cache = new Map<string, string>();
const INBOX_TTL_DAYS = 30;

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
    // Inbound farmer message: replies "1"/"2", or a location pin during onboarding.
    const lat = p.get("Latitude");
    const lon = p.get("Longitude");
    const fresh = await recordOnce(`msg#${sid}`, {
      kind: "message", from: p.get("WaId") ?? bareNumber(p.get("From")),
      type: p.get("MessageType") ?? (lat ? "location" : "text"), text: p.get("Body") || null,
      location: lat && lon ? { latitude: Number(lat), longitude: Number(lon) } : null, receivedAt,
    });
    console.log(fresh ? "message" : "duplicate message", sid);
  } else {
    // Status callback for a message we sent: queued -> sent -> delivered -> read (or failed/undelivered).
    const status = p.get("MessageStatus") ?? p.get("SmsStatus") ?? "unknown";
    const code = p.get("ErrorCode");
    const fresh = await recordOnce(`status#${sid}#${status}`, {
      kind: "status", messageId: sid, status, recipient: bareNumber(p.get("To")),
      errors: code ? [{ code, message: p.get("ErrorMessage") }] : null, receivedAt,
    });
    console.log(fresh ? "status" : "duplicate status", sid, status);
  }
  // Empty TwiML: acknowledge without sending an automatic reply.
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
        // Inbound farmer message: replies "1"/"2", or a location pin during onboarding.
        const fresh = await recordOnce(`msg#${m.id}`, {
          kind: "message", from: m.from, type: m.type, text: m.text?.body ?? null,
          location: m.location ?? null, receivedAt: new Date().toISOString(),
        });
        console.log(fresh ? "message" : "duplicate message", m.id, m.type);
      }
      for (const s of value.statuses ?? []) {
        // Delivery receipt for a message we sent: sent -> delivered -> read (or failed).
        const fresh = await recordOnce(`status#${s.id}#${s.status}`, {
          kind: "status", messageId: s.id, status: s.status, recipient: s.recipient_id,
          errors: s.errors ?? null, receivedAt: new Date().toISOString(),
        });
        console.log(fresh ? "status" : "duplicate status", s.id, s.status);
      }
    }
  }
  return { statusCode: 200, body: "ok" }; // always 200 quickly, or Meta retries
}
