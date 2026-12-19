// Where farmers join. Not secrets: anyone who joins the sandbox sees both values.
// Set NEXT_PUBLIC_WHATSAPP_NUMBER / NEXT_PUBLIC_WHATSAPP_JOIN_CODE to override the Twilio sandbox defaults.

const DEFAULT_NUMBER = "+1 737 250 8034";
const DEFAULT_JOIN_CODE = "join twilio-trial";

export const WHATSAPP_NUMBER = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim() || DEFAULT_NUMBER;
export const JOIN_CODE = process.env.NEXT_PUBLIC_WHATSAPP_JOIN_CODE?.trim() || DEFAULT_JOIN_CODE;

/** wa.me wants the number as digits only, with the country code and no "+". */
export const digitsOnly = (phone: string) => phone.replace(/\D/g, "");

/** The link that opens WhatsApp with the join message already typed, or null if nothing usable is configured. */
export function joinLink(number = WHATSAPP_NUMBER, code = JOIN_CODE): string | null {
  const digits = digitsOnly(number);
  if (digits.length < 8 || !code) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(code)}`;
}
