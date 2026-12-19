import type { Metadata } from "next";
import Link from "next/link";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";
import { LangToggle } from "@/components/LangToggle";
import { t } from "@/lib/i18n";
import { getLang } from "@/lib/lang";

export async function generateMetadata(): Promise<Metadata> {
  const d = t(await getLang());
  return { title: d.meta.title, description: d.meta.description };
}

const navLink = "text-sm text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const d = t(lang);
  return (
    <html lang={lang}>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased dark:bg-neutral-950 dark:text-slate-100">
        <nav className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-neutral-900">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
            <Link href="/" className="font-bold">Paala <span lang="hi">पाला</span></Link>
            {/* Phones: brand and language on the first row, page links on the second. */}
            <div className="order-last flex w-full gap-x-5 sm:order-none sm:w-auto sm:gap-x-6">
              <Link href="/" className={navLink}>{d.nav.tonight}</Link>
              <Link href="/backtest" className={navLink}>{d.nav.backtest}</Link>
              <Link href="/join" className={navLink}>{d.nav.join}</Link>
            </div>
            <LangToggle lang={lang} />
          </div>
        </nav>
        {children}
        <footer className="mx-auto max-w-6xl px-4 py-8 text-xs text-slate-500 sm:px-6">
          {d.footer.forecasts} <a className="underline" href="https://open-meteo.com/">Open-Meteo</a> (ECMWF IFS, CC BY 4.0) ·{" "}
          {d.footer.truth} · {d.footer.map}
        </footer>
      </body>
    </html>
  );
}
