import type { Metadata } from "next";
import { Reliability } from "@/components/charts/Reliability";
import { ValueCurve } from "@/components/charts/ValueCurve";
import { backtest as b } from "@/lib/data";
import { t } from "@/lib/i18n";
import { getLang } from "@/lib/lang";

const pct = (v: number | null | undefined) => (v == null ? "n/a" : `${Math.round(v * 100)}%`);

export async function generateMetadata(): Promise<Metadata> {
  return { title: t(await getLang()).meta.backtestTitle };
}

export default async function BacktestPage() {
  const lang = await getLang();
  const d = t(lang).backtest;
  const tiles = [
    { label: d.caught, value: pct(b.paala.hitRate), vs: d.rawRule(pct(b.baseline.hitRate)) },
    { label: d.value, value: b.paala.value.toFixed(2), vs: d.rawRule(b.baseline.value.toFixed(2)) },
    { label: d.brier, value: b.brierSkillVsClimatology.toFixed(2), vs: d.noSkill },
    { label: d.scored, value: b.period.pairs.toLocaleString("en-IN"), vs: d.noaa(b.stations.length) },
  ];

  return (
    <main className="mx-auto max-w-6xl space-y-8 p-4 sm:p-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">{d.title}</h1>
        <p className="max-w-3xl text-slate-600 dark:text-slate-400">{d.intro(b.stations.length, b.method, b.threshold)}</p>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
            <div className="text-xs uppercase tracking-wide text-slate-500">{tile.label}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{tile.value}</div>
            <div className="text-xs text-slate-500">{tile.vs}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="rounded-lg border border-slate-200 bg-white p-4 lg:col-span-3 dark:border-slate-700 dark:bg-slate-900">
          <h2 className="font-semibold">{d.valueTitle}</h2>
          <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">{d.valueText}</p>
          <ValueCurve points={b.valueCurve} marked={b.costRatio} lang={lang} />
        </section>
        <section className="rounded-lg border border-slate-200 bg-white p-4 lg:col-span-2 dark:border-slate-700 dark:bg-slate-900">
          <h2 className="font-semibold">{d.honestTitle}</h2>
          <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">
            {d.honestText(pct(b.reliability.find((r) => r.bin[0] === 0.2)?.observed))}
          </p>
          <Reliability bins={b.reliability} lang={lang} />
        </section>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
        <h2 className="mb-2 font-semibold">{d.tableTitle(b.costRatio)}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <thead className="text-xs uppercase text-slate-500">
              <tr className="border-b border-slate-200 dark:border-slate-700">
                {d.tableHeaders.map((h, i) => (
                  <th key={h} className={`py-2 font-medium ${i < d.tableHeaders.length - 1 ? "pr-3" : ""}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.byThreshold.map((r) => (
                <tr key={r.threshold} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="py-2 pr-3">{r.threshold} °C</td>
                  <td className="py-2 pr-3">{r.frostNights}</td>
                  <td className="py-2 pr-3">{pct(r.paala.hitRate)}</td>
                  <td className="py-2 pr-3">{pct(r.paala.falseAlarmRatio)}</td>
                  <td className="py-2 pr-3">{r.paala.value?.toFixed(2)}</td>
                  <td className="py-2 pr-3">{pct(r.baseline.hitRate)}</td>
                  <td className="py-2">{r.baseline.value?.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-500">{d.tableNote}</p>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
          <h2 className="font-semibold text-slate-900 dark:text-slate-100">{d.method}</h2>
          <p>{d.methodText(b.model, b.lead, b.truth, b.calibration.a, b.calibration.b, b.calibration.sigma)}</p>
          <p>{d.biasText(`${b.temperature.rawBias > 0 ? "+" : ""}${b.temperature.rawBias}`, b.temperature.rawMae)}</p>
          <h2 className="pt-2 font-semibold text-slate-900 dark:text-slate-100">{d.robustness}</h2>
          <p>
            {d.robustnessText}{" "}
            <a className="underline" href="https://github.com/ka-mukherjee/paala/blob/main/science/output/robustness.md">
              {d.robustnessLink}
            </a>
          </p>
          <h2 className="pt-2 font-semibold text-slate-900 dark:text-slate-100">{d.limits}</h2>
          <p>{d.limitsText(b.period.frostNights)}</p>
        </section>
        <section>
          <h2 className="mb-2 font-semibold">{d.stations}</h2>
          <div className="max-h-72 overflow-y-auto rounded border border-slate-200 dark:border-slate-700">
            <table className="w-full text-left text-sm tabular-nums">
              <thead className="sticky top-0 bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900">
                <tr>{d.stationHeaders.map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody>
                {b.stations.map((s) => (
                  <tr key={s.id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="px-3 py-1.5">{s.name}</td><td className="px-3 py-1.5">{s.pairs}</td><td className="px-3 py-1.5">{s.frostNights}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
