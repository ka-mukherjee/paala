import type { Metadata } from "next";
import QRCode from "qrcode";
import { Rich } from "@/components/Rich";
import { JOIN_SCAN, JOIN_STEPS, t } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { JOIN_CODE, WHATSAPP_NUMBER, joinLink } from "@/lib/whatsapp";

export async function generateMetadata(): Promise<Metadata> {
  return { title: t(await getLang()).meta.joinTitle };
}

export default async function JoinPage() {
  const d = t(await getLang()).join;
  const link = joinLink();
  const qr = link ? await QRCode.toString(link, { type: "svg", margin: 1 }) : null;

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">{d.title}</h1>
        <p className="max-w-3xl text-slate-600 dark:text-slate-400">{d.intro}</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-2 dark:border-slate-700 dark:bg-slate-900">
          {link && qr ? (
            <div className="flex flex-col items-center gap-4 text-center">
              <div role="img" aria-label={d.qrAria(WHATSAPP_NUMBER, JOIN_CODE)}
                className="aspect-square w-56 rounded-md bg-white p-2 ring-1 ring-slate-200 sm:w-64 dark:ring-slate-700 [&_svg]:h-full [&_svg]:w-full"
                dangerouslySetInnerHTML={{ __html: qr }} />
              <p className="text-sm text-slate-600 dark:text-slate-400">
                <span lang="hi">{JOIN_SCAN.hi}</span>
                <br /><span lang="en">{JOIN_SCAN.en}</span>
              </p>
              <a href={link} target="_blank" rel="noopener noreferrer"
                className="rounded-full bg-slate-900 px-5 py-2 text-sm font-medium text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200">
                {d.open}
              </a>
              <dl className="grid w-full grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-slate-100 pt-4 text-left text-sm dark:border-slate-800">
                <dt className="text-slate-500">{d.number}</dt>
                <dd className="font-medium tabular-nums">{WHATSAPP_NUMBER}</dd>
                <dt className="text-slate-500">{d.message}</dt>
                <dd><code className="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">{JOIN_CODE}</code></dd>
              </dl>
              <p className="text-xs text-slate-500">{d.computer}</p>
            </div>
          ) : (
            <div className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <h2 className="font-semibold text-slate-900 dark:text-slate-100">{d.notConfigured}</h2>
              <p>{d.notConfiguredText}</p>
              <p className="text-xs text-slate-500">
                <Rich text={d.operators("NEXT_PUBLIC_WHATSAPP_NUMBER", "NEXT_PUBLIC_WHATSAPP_JOIN_CODE")} />
              </p>
            </div>
          )}
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-3 dark:border-slate-700 dark:bg-slate-900">
          <h2 className="mb-4 font-semibold">{d.stepsTitle}</h2>
          {/* Hindi and English side by side whichever language is chosen: farmers read one, officers the other. */}
          <ol className="space-y-4">
            {JOIN_STEPS.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {i + 1}
                </span>
                <div className="grid flex-1 gap-1 sm:grid-cols-2 sm:gap-4">
                  <p lang="hi">{s.hi}</p>
                  <p lang="en" className="text-sm text-slate-600 sm:text-base dark:text-slate-400">{s.en}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <p className="flex items-start gap-3 rounded-lg border border-slate-300 bg-slate-100 p-4 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        <span className="shrink-0 rounded bg-slate-900 px-1.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-white dark:bg-white dark:text-slate-900">{d.trial}</span>
        <span>{d.trialText}</span>
      </p>
    </main>
  );
}
