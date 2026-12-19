import type { Metadata } from "next";
import Link from "next/link";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Paala · पाला: the frost call before sunset",
  description: "Frost decisions for rabi fields, sent as Hindi WhatsApp alerts only when protection is worth it.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased dark:bg-neutral-950 dark:text-slate-100">
        <nav className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-neutral-900">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
            <Link href="/" className="font-bold">Paala <span lang="hi">पाला</span></Link>
            <Link href="/" className="text-sm text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">Tonight</Link>
            <Link href="/backtest" className="text-sm text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">Does it work?</Link>
            <Link href="/join" className="text-sm text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">Join</Link>
          </div>
        </nav>
        {children}
        <footer className="mx-auto max-w-6xl px-4 py-8 text-xs text-slate-500 sm:px-6">
          Forecasts: <a className="underline" href="https://open-meteo.com/">Open-Meteo</a> (ECMWF IFS, CC BY 4.0) ·
          Station truth: NOAA GSOD via the Registry of Open Data on AWS · Map: Amazon Location Service or OpenFreeMap © OpenStreetMap
        </footer>
      </body>
    </html>
  );
}
