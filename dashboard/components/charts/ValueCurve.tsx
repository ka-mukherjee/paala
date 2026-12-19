"use client";

import { useEffect, useRef, useState } from "react";
import { t, type Lang } from "@/lib/i18n";

type Point = { costRatio: number; paala: number; baseline: number };

// viewBox close to the rendered width (~540px in its column) so 11px text stays ~11px on screen.
// Narrower columns (phones) get a viewBox as wide as the column instead of a shrunken 540.
const W_MAX = 540, W_MIN = 280, H = 280, M = { l: 40, r: 64, t: 16, b: 40 };
const Y_MIN = -1, Y_MAX = 0.6;
const y = (v: number) => M.t + ((Y_MAX - Math.max(Y_MIN, v)) / (Y_MAX - Y_MIN)) * (H - M.t - M.b);


/** Economic value vs the farmer's cost ratio: two series, one axis, crosshair + tooltip on hover. */
export function ValueCurve({ points, marked, lang }: { points: Point[]; marked: number; lang: Lang }) {
  const C = t(lang).charts;
  const V = C.value;
  const SERIES = [
    { key: "paala" as const, name: V.paalaSeries, end: C.paala, color: "var(--series-1)" },
    { key: "baseline" as const, name: V.rawSeries, end: C.rawRule, color: "var(--series-2)" },
  ];
  const [hover, setHover] = useState<Point | null>(null);
  const [W, setW] = useState(W_MAX);
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!frame.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(Math.max(W_MIN, Math.min(W_MAX, e.contentRect.width)))));
    ro.observe(frame.current);
    return () => ro.disconnect();
  }, []);
  const x = (v: number) => M.l + v * (W - M.l - M.r);
  const path = (pts: Point[], key: "paala" | "baseline") =>
    pts.map((p, i) => `${i ? "L" : "M"}${x(p.costRatio).toFixed(1)},${y(p[key]).toFixed(1)}`).join("");

  function onMove(e: React.MouseEvent<SVGRectElement>) {
    const box = e.currentTarget.getBoundingClientRect(); // the hit rect spans the plot area, C/L 0..1
    const v = (e.clientX - box.left) / box.width;
    const near = points.reduce((a, b) => (Math.abs(b.costRatio - v) < Math.abs(a.costRatio - v) ? b : a));
    setHover(near);
  }

  const last = points[points.length - 1];
  return (
    <figure className="space-y-2">
      <div className="flex flex-wrap gap-4 text-xs" style={{ color: "var(--chart-ink-2)" }}>
        {SERIES.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4" style={{ background: s.color }} />{s.name}
          </span>
        ))}
      </div>
      <div className="relative" ref={frame}>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[640px]" role="img"
          aria-label={V.aria}>
          {[-1, -0.5, 0, 0.5].map((t) => (
            <g key={t}>
              <line x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--chart-axis)" : "var(--chart-grid)"} />
              <text x={M.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--chart-ink-2)">{t}</text>
            </g>
          ))}
          {[0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => (
            <text key={t} x={x(t)} y={H - M.b + 16} textAnchor="middle" fontSize="11" fill="var(--chart-ink-2)">{t}</text>
          ))}
          <text x={(M.l + W - M.r) / 2} y={H - 4} textAnchor="middle" fontSize="11" fill="var(--chart-ink-2)">
            {V.xTitle}
          </text>
          <line x1={x(marked)} x2={x(marked)} y1={M.t} y2={H - M.b} stroke="var(--chart-axis)" strokeDasharray="4 4" />
          <text x={x(marked) + 4} y={M.t + 10} fontSize="11" fill="var(--chart-ink-2)">{V.marked(marked)}</text>
          {SERIES.map((s) => (
            <path key={s.key} d={path(points, s.key)} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" />
          ))}
          {/* Direct labels at the line ends (they sit far apart). */}
          {SERIES.map((s) => (
            <text key={s.key} x={x(last.costRatio) + 6} y={y(last[s.key]) + 4} fontSize="11" fill="var(--chart-ink)">
              {s.end}
            </text>
          ))}
          {hover && (
            <g>
              <line x1={x(hover.costRatio)} x2={x(hover.costRatio)} y1={M.t} y2={H - M.b} stroke="var(--chart-ink-2)" />
              {SERIES.map((s) => (
                <circle key={s.key} cx={x(hover.costRatio)} cy={y(hover[s.key])} r="4"
                  fill={s.color} stroke="var(--chart-surface)" strokeWidth="2" />
              ))}
            </g>
          )}
          <rect x={M.l} y={M.t} width={W - M.l - M.r} height={H - M.t - M.b} fill="transparent"
            onMouseMove={onMove} onMouseLeave={() => setHover(null)} />
        </svg>
        {hover && (
          <div className="pointer-events-none absolute right-2 top-2 rounded border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <div className="font-medium">C/L = {hover.costRatio}</div>
            <div>{C.paala}: {hover.paala.toFixed(2)}</div>
            <div>{C.rawRule}: {hover.baseline < Y_MIN ? `${hover.baseline.toFixed(2)} (${V.offScale})` : hover.baseline.toFixed(2)}</div>
          </div>
        )}
      </div>
      <figcaption className="text-xs text-slate-500">
        {V.caption}
      </figcaption>
      <details className="text-xs">
        <summary className="cursor-pointer text-slate-500">{C.tableView}</summary>
        <table className="mt-2 tabular-nums">
          <thead><tr><th className="pr-4 text-left">C/L</th><th className="pr-4 text-left">{C.paala}</th><th className="text-left">{C.rawRule}</th></tr></thead>
          <tbody>{points.map((p) => (
            <tr key={p.costRatio}><td className="pr-4">{p.costRatio}</td><td className="pr-4">{p.paala}</td><td>{p.baseline}</td></tr>
          ))}</tbody>
        </table>
      </details>
    </figure>
  );
}
