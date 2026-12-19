import type { Action } from "./types";

/** The exact Hindi text the farmer receives; mirrors message_text() in backend/src/notify/app.py. */
export function messageText(action: Action, pFrost: number): string | null {
  const pct = Math.round(pFrost * 100);
  if (action === "ALERT" || action === "UPDATE") {
    return (action === "UPDATE" ? "अपडेट: " : "") +
      `आज रात आपके खेत में पाला पड़ने की ${pct}% संभावना है। शाम 7 बजे से पहले हल्की सिंचाई करें। ` +
      "जवाब दें: 1 = कर दी, 2 = नहीं कर सकता।";
  }
  if (action === "ALL_CLEAR") return `अपडेट: आज रात पाले का खतरा अब कम है (${pct}%)। आज सिंचाई की ज़रूरत नहीं।`;
  return null;
}

/** English gloss shown under the Hindi, for officers and judges. */
export function messageGloss(action: Action, pFrost: number): string | null {
  const pct = Math.round(pFrost * 100);
  if (action === "ALERT" || action === "UPDATE") {
    return `${action === "UPDATE" ? "Update: " : ""}${pct}% chance of frost on your field tonight. ` +
      "Give a light irrigation before 7 PM. Reply 1 = done, 2 = can't.";
  }
  if (action === "ALL_CLEAR") return `Update: frost risk tonight is now low (${pct}%). No irrigation needed today.`;
  return null;
}

export const CROP_LABEL: Record<string, string> = {
  mustard: "Mustard · सरसों", potato: "Potato · आलू", gram: "Gram · चना", wheat: "Wheat · गेहूं",
};
