"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { t, type Lang } from "@/lib/i18n";
import type { Calibration, FieldDecision } from "@/lib/types";
import { AlertLog } from "./AlertLog";
import { riskLevel } from "./RiskBadge";
import { WhyPanel } from "./WhyPanel";

// MapLibre needs the browser (WebGL), so the map renders client-side only.
const FieldMap = dynamic(() => import("./FieldMap"), {
  ssr: false,
  loading: () => <div className="h-[300px] animate-pulse rounded-lg bg-slate-100 md:h-[420px] dark:bg-slate-800" />,
});

type Props = { fields: FieldDecision[]; cal: Calibration; pairs: number; live: boolean; lang: Lang };

export function Dashboard({ fields, cal, pairs, live, lang }: Props) {
  const d = t(lang);
  const [selected, setSelected] = useState<string | null>(fields[0]?.fieldId ?? null);
  const current = fields.find((f) => f.fieldId === selected) ?? null;
  const why = useRef<HTMLElement>(null);
  // On phones the Why panel sits far above the log, so picking a card there scrolls up to it.
  const pickFromLog = (id: string) => {
    setSelected(id);
    if (window.matchMedia("(max-width: 767px)").matches) why.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const alerts = fields.filter((f) => f.action === "ALERT" || f.action === "UPDATE");
  const watch = fields.filter((f) => riskLevel(f) === "watch").length;
  const delivered = alerts.filter((f) => f.delivery === "delivered" || f.delivery === "read").length;
  const replied = alerts.filter((f) => f.reply).length;

  const stats = [
    { label: d.tiles.fields, value: String(fields.length) },
    { label: live ? d.tiles.alertsSent : d.tiles.alertsWould, value: String(alerts.length) },
    { label: d.tiles.watch, value: String(watch) },
    live
      ? { label: d.tiles.deliveredReplied, value: `${delivered} · ${replied}` }
      : { label: d.tiles.coldest, value: fields.length ? `${Math.min(...fields.map((f) => f.tminForecast)).toFixed(1)} °C` : "—" },
  ];

  if (!fields.length) {
    return <p className="rounded-lg border border-slate-200 p-6 text-slate-600 dark:border-slate-700">{d.emptyNight}</p>;
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
            <div className="text-xs uppercase tracking-wide text-slate-500">{s.label}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{s.value}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-5">
        <section className="lg:col-span-3">
          <h2 className="mb-2 font-semibold">{d.sections.map}</h2>
          <FieldMap fields={fields} selected={selected} onSelect={setSelected} lang={lang} />
        </section>
        <section ref={why} className="scroll-mt-4 rounded-lg border border-slate-200 bg-white p-4 lg:col-span-2 dark:border-slate-700 dark:bg-slate-900">
          <h2 className="mb-3 font-semibold">{d.sections.why}</h2>
          <WhyPanel d={current} cal={cal} pairs={pairs} lang={lang} />
        </section>
      </div>
      <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
        <h2 className="mb-2 font-semibold">{d.sections.log}</h2>
        <AlertLog fields={fields} selected={selected} onSelect={pickFromLog} lang={lang} />
      </section>
    </div>
  );
}
