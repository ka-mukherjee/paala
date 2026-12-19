import { Reliability } from "@/components/charts/Reliability";
import { ValueCurve } from "@/components/charts/ValueCurve";
import { backtest as b } from "@/lib/data";

const pct = (v: number | null | undefined) => (v == null ? "n/a" : `${Math.round(v * 100)}%`);

export const metadata = { title: "Does it work? · Paala backtest" };

export default function BacktestPage() {
  const tiles = [
    { label: "Cold nights caught", value: pct(b.paala.hitRate), vs: `raw rule ${pct(b.baseline.hitRate)}` },
    { label: "Economic value", value: b.paala.value.toFixed(2), vs: `raw rule ${b.baseline.value.toFixed(2)}` },
    { label: "Brier skill vs climatology", value: b.brierSkillVsClimatology.toFixed(2), vs: "0 = no skill" },
    { label: "Station-nights scored", value: b.period.pairs.toLocaleString("en-IN"), vs: `${b.stations.length} NOAA stations` },
  ];

  return (
    <main className="mx-auto max-w-6xl space-y-8 p-4 sm:p-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">Does it work?</h1>
        <p className="max-w-3xl text-slate-600 dark:text-slate-400">
          We replayed every Dec–Feb night we could (February 2024 and winter 2024-25) at {b.stations.length} plains weather
          stations. Each night was judged by a calibration that never saw that week ({b.method}). A night counts as cold
          when the station minimum fell to {b.threshold} °C or below. Weather stations sit in towns, and open fields run
          colder, so that is a ground-frost night in the fields. The comparison is the obvious rule: alert when the raw
          forecast minimum is below {b.threshold} °C.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
            <div className="text-xs uppercase tracking-wide text-slate-500">{t.label}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{t.value}</div>
            <div className="text-xs text-slate-500">{t.vs}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="rounded-lg border border-slate-200 bg-white p-4 lg:col-span-3 dark:border-slate-700 dark:bg-slate-900">
          <h2 className="font-semibold">Worth acting on, where protection is cheap</h2>
          <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">
            Paala beats the raw rule at every cost ratio from 0.05 to 0.45. When protection is expensive, Paala
            stays silent (value 0), while the raw rule keeps alerting and costs farmers money.
          </p>
          <ValueCurve points={b.valueCurve} marked={b.costRatio} />
        </section>
        <section className="rounded-lg border border-slate-200 bg-white p-4 lg:col-span-2 dark:border-slate-700 dark:bg-slate-900">
          <h2 className="font-semibold">Its percentages mean what they say</h2>
          <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">
            Nights Paala called 20–30% turned cold {pct(b.reliability.find((r) => r.bin[0] === 0.2)?.observed)} of the time.
            Points near the dashed line are honest probabilities.
          </p>
          <Reliability bins={b.reliability} />
        </section>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
        <h2 className="mb-2 font-semibold">At C/L = {b.costRatio}, by danger temperature</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <thead className="text-xs uppercase text-slate-500">
              <tr className="border-b border-slate-200 dark:border-slate-700">
                <th className="py-2 pr-3 font-medium">Cold night = min ≤</th>
                <th className="py-2 pr-3 font-medium">Cold nights</th>
                <th className="py-2 pr-3 font-medium">Paala caught</th>
                <th className="py-2 pr-3 font-medium">Paala false alarms</th>
                <th className="py-2 pr-3 font-medium">Paala value</th>
                <th className="py-2 pr-3 font-medium">Raw rule caught</th>
                <th className="py-2 font-medium">Raw rule value</th>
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
        <p className="mt-2 text-xs text-slate-500">Below 3 °C there were too few cold nights at these stations to score.</p>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
          <h2 className="font-semibold text-slate-900 dark:text-slate-100">Method</h2>
          <p>Forecast: {b.model}, {b.lead}. Truth: {b.truth}. Calibration shipped to the Lambda:
            observed = {b.calibration.a} + {b.calibration.b} × forecast, σ = {b.calibration.sigma} °C.</p>
          <p>Raw forecast bias {b.temperature.rawBias > 0 ? "+" : ""}{b.temperature.rawBias} °C; mean absolute error {b.temperature.rawMae} °C.</p>
          <h2 className="pt-2 font-semibold text-slate-900 dark:text-slate-100">Limits</h2>
          <p>{b.period.frostNights} cold nights in two partial winters is a small sample. Station minimums are a proxy
            for frost on a field. The calibration is pooled across stations. The 7:30 AM farmer reports are there to
            replace both proxies with field truth.</p>
        </section>
        <section>
          <h2 className="mb-2 font-semibold">Stations</h2>
          <div className="max-h-72 overflow-y-auto rounded border border-slate-200 dark:border-slate-700">
            <table className="w-full text-left text-sm tabular-nums">
              <thead className="sticky top-0 bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900">
                <tr><th className="px-3 py-2 font-medium">Station</th><th className="px-3 py-2 font-medium">Nights</th><th className="px-3 py-2 font-medium">Cold</th></tr>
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
