import Link from "next/link";
import { Dashboard } from "@/components/Dashboard";
import { NightHistory } from "@/components/NightHistory";
import { Rich } from "@/components/Rich";
import { API, VIEWS, backtest, loadNight, loadSummary, pickView } from "@/lib/data";
import { t } from "@/lib/i18n";
import { getLang } from "@/lib/lang";

export const dynamic = "force-dynamic";

type Search = Promise<{ view?: string; night?: string }>;

export default async function Page({ searchParams }: { searchParams: Search }) {
  const { view: requested, night } = await searchParams;
  const view = pickView(requested);
  const [fields, summary, lang] = await Promise.all([
    loadNight(view, night), view === "live" ? loadSummary() : null, getLang(),
  ]);
  const d = t(lang);
  const shownNight = fields[0]?.nightDate ?? night ?? "";
  const views = VIEWS.filter((v) => v !== "live" || API);

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="space-y-3">
        <div>
          <h1 className="text-2xl font-bold">{d.home.title}</h1>
          <p className="text-slate-600 dark:text-slate-400">{d.home.intro}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {views.map((v) => (
            <Link key={v} href={`/?view=${v}`}
              className={`rounded-full border px-3 py-1 text-sm ${v === view
                ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
                : "border-slate-300 text-slate-700 hover:bg-white dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-900"}`}>
              {d.views[v].label}
            </Link>
          ))}
          {view === "live" && (
            <form className="flex items-center gap-2 text-sm">
              <input type="hidden" name="view" value="live" />
              <input type="date" name="night" defaultValue={shownNight} aria-label={d.home.nightInput}
                className="rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-600 dark:bg-slate-900" />
              <button className="rounded border border-slate-300 px-2 py-1 dark:border-slate-600">{d.home.show}</button>
            </form>
          )}
        </div>
        <p className="text-sm text-slate-500 [&_b]:text-slate-700 dark:[&_b]:text-slate-300">
          <Rich text={d.home.nightOf(shownNight || "—")} /> {d.views[view].note}
        </p>
      </header>
      <Dashboard fields={fields} cal={backtest.calibration} pairs={backtest.period.pairs} live={view === "live"} lang={lang} />
      {summary && <NightHistory nights={summary} lang={lang} />}
    </main>
  );
}
