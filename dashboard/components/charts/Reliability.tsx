"use client";

import { useState } from "react";

type Bin = { bin: [number, number]; n: number; forecast: number; observed: number };

const S = 300, M = { l: 44, r: 12, t: 12, b: 40 };
const MIN_N = 10; // below this many station-nights a bin's observed rate is mostly noise
const px = (v: number) => M.l + v * (S - M.l - M.r);
const py = (v: number) => M.t + (1 - v) * (S - M.t - M.b);

/** Forecast probability vs observed frequency; on the diagonal = honest percentages. One series, no legend. */
export function Reliability({ bins }: { bins: Bin[] }) {
  const [hover, setHover] = useState<Bin | null>(null);
  return (
    <figure className="space-y-2">
      <div className="relative mx-auto max-w-sm">
        <svg viewBox={`0 0 ${S} ${S}`} className="w-full" role="img" aria-label="Reliability diagram">
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <g key={t}>
              <line x1={M.l} x2={S - M.r} y1={py(t)} y2={py(t)} stroke="var(--chart-grid)" />
              <text x={M.l - 6} y={py(t) + 4} textAnchor="end" fontSize="11" fill="var(--chart-ink-2)">{t * 100}%</text>
              <text x={px(t)} y={S - M.b + 16} textAnchor="middle" fontSize="11" fill="var(--chart-ink-2)">{t * 100}%</text>
            </g>
          ))}
          <line x1={px(0)} y1={py(0)} x2={px(1)} y2={py(1)} stroke="var(--chart-axis)" strokeDasharray="4 4" />
          <text x={px(0.62)} y={py(0.7)} fontSize="11" fill="var(--chart-ink-2)" transform={`rotate(-45 ${px(0.62)} ${py(0.7)})`}>perfectly honest</text>
          <text x={(M.l + S - M.r) / 2} y={S - 4} textAnchor="middle" fontSize="11" fill="var(--chart-ink-2)">Paala said</text>
          <text x={12} y={(M.t + S - M.b) / 2} textAnchor="middle" fontSize="11" fill="var(--chart-ink-2)"
            transform={`rotate(-90 12 ${(M.t + S - M.b) / 2})`}>Cold night happened</text>
          {/* The line joins only well-sampled bins; sparse bins are hollow dots, unjoined. */}
          <polyline points={bins.filter((b) => b.n >= MIN_N).map((b) => `${px(b.forecast)},${py(b.observed)}`).join(" ")}
            fill="none" stroke="var(--series-1)" strokeWidth="2" />
          {bins.map((b) => (
            <g key={b.bin[0]} onMouseEnter={() => setHover(b)} onMouseLeave={() => setHover(null)}>
              <circle cx={px(b.forecast)} cy={py(b.observed)} r="14" fill="transparent" />
              <circle cx={px(b.forecast)} cy={py(b.observed)} r={hover === b ? 6 : 4.5}
                fill={b.n >= MIN_N ? "var(--series-1)" : "var(--chart-surface)"}
                stroke={b.n >= MIN_N ? "var(--chart-surface)" : "var(--series-1)"} strokeWidth="2" />
            </g>
          ))}
        </svg>
        {hover && (
          <div className="pointer-events-none absolute left-14 top-2 rounded border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <div className="font-medium">Forecast {Math.round(hover.bin[0] * 100)}–{Math.round(hover.bin[1] * 100)}%</div>
            <div>Paala said {Math.round(hover.forecast * 100)}% on average</div>
            <div>Happened {Math.round(hover.observed * 100)}% of the time</div>
            <div className="text-slate-500">{hover.n} station-nights{hover.n < MIN_N ? " (few: noisy)" : ""}</div>
          </div>
        )}
      </div>
      <figcaption className="text-xs text-slate-500">
        Hollow dots: fewer than {MIN_N} station-nights in that bin ({bins.filter((b) => b.n < MIN_N).map((b) => b.n).join(", ")}), too few to judge.
      </figcaption>
      <details className="text-xs">
        <summary className="cursor-pointer text-slate-500">Table view</summary>
        <table className="mt-2 tabular-nums">
          <thead><tr><th className="pr-4 text-left">Bin</th><th className="pr-4 text-left">Said</th><th className="pr-4 text-left">Happened</th><th className="text-left">Nights</th></tr></thead>
          <tbody>{bins.map((b) => (
            <tr key={b.bin[0]}>
              <td className="pr-4">{Math.round(b.bin[0] * 100)}–{Math.round(b.bin[1] * 100)}%</td>
              <td className="pr-4">{Math.round(b.forecast * 100)}%</td>
              <td className="pr-4">{Math.round(b.observed * 100)}%</td>
              <td>{b.n}</td>
            </tr>
          ))}</tbody>
        </table>
      </details>
    </figure>
  );
}
