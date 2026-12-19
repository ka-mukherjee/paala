import QRCode from "qrcode";
import { JOIN_CODE, WHATSAPP_NUMBER, joinLink } from "@/lib/whatsapp";

export const metadata = { title: "Join Paala on WhatsApp" };

// What the farmer answers after joining: the questions in TEXT, backend/src/webhook/conversation.ts.
const STEPS: { hi: string; en: string }[] = [
  { hi: "खेत में खड़े होकर अपनी लोकेशन भेजें: 📎 → Location।", en: "Standing in the field, send your location pin: 📎 → Location." },
  { hi: "खेत में कौन सी फसल है? 1 = सरसों, 2 = आलू, 3 = चना, 4 = गेहूं", en: "Pick the crop: 1 mustard, 2 potato, 3 gram, 4 wheat." },
  { hi: "बुवाई को कितने दिन हुए? सिर्फ़ संख्या लिखें, जैसे 45 (या तारीख, जैसे 25/10)।", en: "Days since sowing, such as 45, or the sowing date, such as 25/10." },
  { hi: "ज़रूरत पड़ने पर क्या आप शाम को हल्की सिंचाई कर सकते हैं? 1 = हाँ, 2 = नहीं", en: "Can you give a light irrigation tonight if needed? 1 yes, 2 no." },
  {
    hi: "हो गया! ✅ जिस रात पाले का खतरा होगा, दोपहर 2:30 बजे संदेश आएगा। बाकी रातों को कोई संदेश नहीं आएगा। रोकने के लिए STOP लिखें।",
    en: "Done. Messages come at 2:30 PM, only on nights with real frost risk. Send STOP to stop.",
  },
];

export default async function JoinPage() {
  const link = joinLink();
  const qr = link ? await QRCode.toString(link, { type: "svg", margin: 1 }) : null;

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">Join Paala on WhatsApp</h1>
        <p className="max-w-3xl text-slate-600 dark:text-slate-400">
          Scan the code with a phone camera. WhatsApp opens with the join message already typed: press send, then
          answer four short questions in Hindi. After that Paala writes only on nights when frost is worth acting on.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-2 dark:border-slate-700 dark:bg-slate-900">
          {link && qr ? (
            <div className="flex flex-col items-center gap-4 text-center">
              <div role="img" aria-label={`QR code: opens WhatsApp to ${WHATSAPP_NUMBER} with "${JOIN_CODE}" typed`}
                className="aspect-square w-56 rounded-md bg-white p-2 ring-1 ring-slate-200 sm:w-64 dark:ring-slate-700 [&_svg]:h-full [&_svg]:w-full"
                dangerouslySetInnerHTML={{ __html: qr }} />
              <p className="text-sm text-slate-600 dark:text-slate-400">
                <span lang="hi">कैमरे से स्कैन करें, फिर WhatsApp में लिखा संदेश भेज दें।</span>
                <br />Scan with the camera, then send the message WhatsApp has typed.
              </p>
              <a href={link} target="_blank" rel="noopener noreferrer"
                className="rounded-full bg-slate-900 px-5 py-2 text-sm font-medium text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200">
                Open WhatsApp
              </a>
              <dl className="grid w-full grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-slate-100 pt-4 text-left text-sm dark:border-slate-800">
                <dt className="text-slate-500">Number</dt>
                <dd className="font-medium tabular-nums">{WHATSAPP_NUMBER}</dd>
                <dt className="text-slate-500">Message</dt>
                <dd><code className="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">{JOIN_CODE}</code></dd>
              </dl>
              <p className="text-xs text-slate-500">On a computer? Send that message to that number from your phone&apos;s WhatsApp.</p>
            </div>
          ) : (
            <div className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <h2 className="font-semibold text-slate-900 dark:text-slate-100">Not configured yet</h2>
              <p>
                The WhatsApp number for sign-up hasn&apos;t been set on this deployment. Please check back soon, or ask
                the team for the number.
              </p>
              <p className="text-xs text-slate-500">
                Operators: set <code>NEXT_PUBLIC_WHATSAPP_NUMBER</code> and <code>NEXT_PUBLIC_WHATSAPP_JOIN_CODE</code>.
              </p>
            </div>
          )}
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-3 dark:border-slate-700 dark:bg-slate-900">
          <h2 className="mb-4 font-semibold">Then answer in WhatsApp</h2>
          <ol className="space-y-4">
            {STEPS.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {i + 1}
                </span>
                <div className="grid flex-1 gap-1 sm:grid-cols-2 sm:gap-4">
                  <p lang="hi">{s.hi}</p>
                  <p className="text-sm text-slate-600 sm:text-base dark:text-slate-400">{s.en}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <p className="flex items-start gap-3 rounded-lg border border-slate-300 bg-slate-100 p-4 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        <span className="shrink-0 rounded bg-slate-900 px-1.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-white dark:bg-white dark:text-slate-900">Trial</span>
        <span>During the hackathon this runs on Twilio&apos;s WhatsApp sandbox: only numbers added by the team receive messages.</span>
      </p>
    </main>
  );
}
