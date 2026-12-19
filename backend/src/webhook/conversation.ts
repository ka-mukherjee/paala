// The farmer's side of Paala, as a pure function: (farmer record, incoming message) -> (reply, effects).
// No AWS calls here, so every branch is unit-tested; index.ts applies the effects.
import { createHash } from "node:crypto";

export type Awaiting = { kind: "alert" | "morning"; fieldId: string; nightDate: string; askedAt: string };
export type Step = "location" | "crop" | "sowing" | "irrigate" | "done";

export type Farmer = {
  farmerId: string;
  phone: string;
  language: string;
  channel: string;
  onboarding?: Step;
  draft?: { lat?: number; lon?: number; crop?: string; sowingDate?: string };
  optedOut?: boolean;
  consentAt?: string;
  createdAt?: string;
  awaiting?: Awaiting;
};

export type Field = {
  farmerId: string; fieldId: string; lat: number; lon: number; cellId: string; crop: string;
  sowingDate: string; canIrrigate: boolean; costRatio: number; createdAt: string; source: "whatsapp";
};

export type Inbound = { text: string | null; location: { latitude: number; longitude: number } | null };

export type Effect =
  | { kind: "saveFarmer"; farmer: Farmer }
  | { kind: "createField"; field: Field }
  | { kind: "recordAnswer"; fieldId: string; nightDate: string; attribute: "reply" | "morningFrost"; value: string | boolean };

export const CROPS: Record<string, { key: string; hi: string }> = {
  "1": { key: "mustard", hi: "सरसों" },
  "2": { key: "potato", hi: "आलू" },
  "3": { key: "gram", hi: "चना" },
  "4": { key: "wheat", hi: "गेहूं" },
};
const CROP_WORDS: Record<string, string> = {
  सरसों: "1", sarson: "1", mustard: "1", आलू: "2", aloo: "2", potato: "2",
  चना: "3", chana: "3", gram: "3", गेहूं: "4", गेहूँ: "4", gehun: "4", wheat: "4",
};
// Light irrigation is cheap next to a lost crop; without water the only protections cost more.
const COST_RATIO = { canIrrigate: 0.3, cannot: 0.5 };
const ANSWER_VALID_HOURS = 18;

export const TEXT = {
  welcome:
    "नमस्ते! 🙏 मैं *पाला* हूँ। जिस रात आपके खेत में पाला पड़ने का खतरा होगा, उसी दोपहर बता दूँगा कि " +
    "शाम को हल्की सिंचाई करनी है या नहीं।\n\nशुरू करने के लिए खेत में खड़े होकर अपनी *लोकेशन* भेजें: 📎 → Location।",
  askLocation: "कृपया खेत की लोकेशन भेजें: 📎 → Location → Send your current location।",
  outsideIndia: "यह लोकेशन भारत के बाहर लगती है। कृपया खेत की लोकेशन फिर से भेजें।",
  askCrop: "धन्यवाद! खेत में कौन सी फसल है?\n1 = सरसों\n2 = आलू\n3 = चना\n4 = गेहूं",
  askSowing: "बुवाई को कितने दिन हुए? सिर्फ़ संख्या लिखें, जैसे 45 (या तारीख, जैसे 25/10)।",
  askIrrigate: "ज़रूरत पड़ने पर क्या आप शाम को हल्की सिंचाई कर सकते हैं?\n1 = हाँ\n2 = नहीं",
  done: (cropHi: string, das: number) =>
    `हो गया! ✅ ${cropHi}, बुवाई ${das} दिन पहले।\n\nजिस रात पाले का खतरा होगा, दोपहर 2:30 बजे संदेश और ` +
    "आवाज़ वाला नोट आएगा। बाकी रातों को कोई संदेश नहीं आएगा।\n\nनया खेत जोड़ने के लिए NEW, रोकने के लिए STOP लिखें।",
  alertDone: "बहुत अच्छा! 👍 सिंचाई से फसल पाले से बचेगी। कल सुबह पूछेंगे कि पाला पड़ा या नहीं।",
  alertCannot: "समझ गए। कल सुबह पूछेंगे कि पाला पड़ा या नहीं, इससे अगली चेतावनी और सटीक होगी।",
  morningThanks: "धन्यवाद! आपका जवाब दर्ज हो गया। 🙏",
  stopped: "ठीक है, अब कोई संदेश नहीं आएगा। फिर से शुरू करने के लिए START लिखें।",
  restarted: "फिर से स्वागत है! ✅ पाले की चेतावनी फिर से चालू है।",
  newField: "नए खेत में खड़े होकर उसकी लोकेशन भेजें: 📎 → Location।",
  help:
    "पाला सिर्फ़ उसी दोपहर संदेश भेजता है जब रात को पाले का खतरा हो।\nNEW = नया खेत जोड़ें\nSTOP = संदेश बंद करें",
};

const hash = (s: string, n: number) => createHash("sha256").update(s).digest("hex").slice(0, n);
/** Phone numbers never appear in keys: the dashboard and logs see only this id. */
export const farmerIdFor = (phone: string) => `wa-${hash(phone, 12)}`;

/** Same 0.25 deg grid as backend/src/notify/forecast.py cell_id. */
export function cellId(lat: number, lon: number): string {
  const snap = (v: number) => (Math.round(v / 0.25) * 0.25).toFixed(2);
  return `${snap(lat)}_${snap(lon)}`;
}

/** Trim, lower-case, and turn Devanagari digits into ASCII. */
export function normalise(text: string | null): string {
  return (text ?? "").trim().toLowerCase().replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
}

/** "1"/"हाँ"/"yes" -> "1", "2"/"नहीं"/"no" -> "2", anything else -> null. */
export function yesNo(t: string): "1" | "2" | null {
  if (["1", "हाँ", "हां", "ha", "haan", "han", "yes", "y"].includes(t)) return "1";
  if (["2", "नहीं", "नही", "nahi", "nahin", "no", "n"].includes(t)) return "2";
  return null;
}

/** Sowing given as days ago ("45") or a day/month ("25/10", "25-10"); returns an ISO date or null. */
export function parseSowing(t: string, today: Date): string | null {
  const ist = new Date(today.getTime() + 5.5 * 3600 * 1000);
  const days = /^(\d{1,3})(\s*(din|दिन|days?))?$/.exec(t);
  if (days) {
    const n = Number(days[1]);
    if (n > 200) return null;
    return new Date(ist.getTime() - n * 86400 * 1000).toISOString().slice(0, 10);
  }
  const dm = /^(\d{1,2})[/\-.](\d{1,2})$/.exec(t);
  if (dm) {
    const d = Number(dm[1]);
    const m = Number(dm[2]);
    if (d < 1 || d > 31 || m < 1 || m > 12) return null;
    let year = ist.getUTCFullYear();
    if (m > ist.getUTCMonth() + 1) year -= 1; // "25/10" said in January means last October
    const date = new Date(Date.UTC(year, m - 1, d));
    const age = (ist.getTime() - date.getTime()) / 86400000;
    return age >= 0 && age <= 200 ? date.toISOString().slice(0, 10) : null;
  }
  return null;
}

const daysSince = (iso: string, today: Date) =>
  Math.round((today.getTime() + 5.5 * 3600 * 1000 - Date.parse(`${iso}T00:00:00Z`)) / 86400000);

function freshAnswer(a: Awaiting | undefined, today: Date): a is Awaiting {
  return !!a && today.getTime() - Date.parse(a.askedAt) < ANSWER_VALID_HOURS * 3600 * 1000;
}

export function converse(farmer: Farmer | null, phone: string, msg: Inbound, today: Date):
  { reply: string; effects: Effect[] } {
  const now = today.toISOString();
  const t = normalise(msg.text);

  if (!farmer) {
    const fresh: Farmer = {
      farmerId: farmerIdFor(phone), phone, language: "hi", channel: "whatsapp",
      onboarding: "location", draft: {}, createdAt: now,
    };
    // A first message that already is the location skips one round trip.
    if (msg.location) return converse(fresh, phone, msg, today);
    return { reply: TEXT.welcome, effects: [{ kind: "saveFarmer", farmer: fresh }] };
  }

  const save = (f: Farmer) => ({ kind: "saveFarmer" as const, farmer: f });

  if (["stop", "बंद", "unsubscribe"].includes(t)) {
    return { reply: TEXT.stopped, effects: [save({ ...farmer, optedOut: true, awaiting: undefined })] };
  }
  if (["start", "शुरू"].includes(t) && farmer.optedOut) {
    return { reply: TEXT.restarted, effects: [save({ ...farmer, optedOut: false })] };
  }
  if (["new", "नया", "नया खेत"].includes(t)) {
    return { reply: TEXT.newField, effects: [save({ ...farmer, onboarding: "location", draft: {} })] };
  }

  const draft = farmer.draft ?? {};
  switch (farmer.onboarding ?? "done") {
    case "location": {
      if (!msg.location) return { reply: TEXT.askLocation, effects: [] };
      const { latitude: lat, longitude: lon } = msg.location;
      if (lat < 6 || lat > 37.5 || lon < 68 || lon > 97.5) return { reply: TEXT.outsideIndia, effects: [] };
      return { reply: TEXT.askCrop, effects: [save({ ...farmer, onboarding: "crop", draft: { lat, lon } })] };
    }
    case "crop": {
      const choice = CROPS[t] ? t : CROP_WORDS[t];
      if (!choice) return { reply: TEXT.askCrop, effects: [] };
      return { reply: TEXT.askSowing,
        effects: [save({ ...farmer, onboarding: "sowing", draft: { ...draft, crop: CROPS[choice].key } })] };
    }
    case "sowing": {
      const sowingDate = parseSowing(t, today);
      if (!sowingDate) return { reply: TEXT.askSowing, effects: [] };
      return { reply: TEXT.askIrrigate,
        effects: [save({ ...farmer, onboarding: "irrigate", draft: { ...draft, sowingDate } })] };
    }
    case "irrigate": {
      const answer = yesNo(t);
      if (!answer || draft.lat === undefined || draft.lon === undefined || !draft.crop || !draft.sowingDate) {
        return { reply: TEXT.askIrrigate, effects: [] };
      }
      const canIrrigate = answer === "1";
      const field: Field = {
        farmerId: farmer.farmerId, fieldId: `f_${hash(farmer.farmerId + now, 8)}`,
        lat: draft.lat, lon: draft.lon, cellId: cellId(draft.lat, draft.lon), crop: draft.crop,
        sowingDate: draft.sowingDate, canIrrigate,
        costRatio: canIrrigate ? COST_RATIO.canIrrigate : COST_RATIO.cannot, createdAt: now, source: "whatsapp",
      };
      const cropHi = Object.values(CROPS).find((c) => c.key === draft.crop)?.hi ?? draft.crop;
      return {
        reply: TEXT.done(cropHi, daysSince(draft.sowingDate, today)),
        effects: [
          save({ ...farmer, onboarding: "done", draft: undefined, consentAt: farmer.consentAt ?? now }),
          { kind: "createField", field },
        ],
      };
    }
  }

  // Onboarded: a "1"/"2" answers whichever question we last asked.
  const answer = yesNo(t);
  if (answer && freshAnswer(farmer.awaiting, today)) {
    const a = farmer.awaiting;
    const cleared = save({ ...farmer, awaiting: undefined });
    if (a.kind === "alert") {
      return { reply: answer === "1" ? TEXT.alertDone : TEXT.alertCannot,
        effects: [{ kind: "recordAnswer", fieldId: a.fieldId, nightDate: a.nightDate, attribute: "reply", value: answer },
          cleared] };
    }
    return { reply: TEXT.morningThanks,
      effects: [{ kind: "recordAnswer", fieldId: a.fieldId, nightDate: a.nightDate, attribute: "morningFrost",
        value: answer === "1" }, cleared] };
  }
  return { reply: TEXT.help, effects: [] };
}
