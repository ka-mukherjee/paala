"use client";

import { useState } from "react";
import { t, type Lang } from "@/lib/i18n";
import type { FieldDecision } from "@/lib/types";
import { RiskBadge, riskLevel } from "./RiskBadge";

type Props = { fields: FieldDecision[]; selected: string | null; onSelect: (id: string) => void; lang: Lang };

/** Every field tonight, riskiest first: what was decided and what happened to the message. */
export function AlertLog({ fields, selected, onSelect, lang }: Props) {
  const d = t(lang);
  const L = d.log;
  const actionText = (f: FieldDecision) => d.actions[f.action] ?? f.action;
  const cropStage = (f: FieldDecision) => `${d.crop(f.crop)} · ${d.stage(f.stage)}`;
  const deliveryText = (f: FieldDecision) => (f.delivery ? `${d.delivery(f.delivery)}${f.voice ? " 🔊" : ""}` : null);
  const replyText = (f: FieldDecision) => (f.reply === "1" ? L.irrigated : f.reply === "2" ? L.couldnt : null);
  const morningText = (f: FieldDecision) => (f.morningFrost == null ? null : f.morningFrost ? L.frost : L.noFrost);
  const [all, setAll] = useState(false);
  // Riskiest first by level, then probability (a 0.5 C/L field can be riskier than a higher-P 0.3 one).
  const rank = (f: FieldDecision) => ({ high: 2, watch: 1, low: 0 })[riskLevel(f)] + (f.delivery || f.reply ? 3 : 0);
  const ordered = [...fields].sort((a, b) => rank(b) - rank(a) || b.pFrost - a.pFrost);
  // Fields needing attention, plus enough quiet ones to fill a screen; the rest behind a toggle.
  const limit = Math.max(8, ordered.filter((f) => rank(f) > 0).length);
  const shown = all ? ordered : ordered.slice(0, limit);
  return (
    <div>
      {/* Phones: one card per field. */}
      <ul className="space-y-2 md:hidden">
        {shown.map((f) => {
          const after = [
            [L.whatsapp, deliveryText(f)], [L.reply, replyText(f)], [L.morning, morningText(f)],
          ].filter((p): p is [string, string] => p[1] != null);
          return (
            <li key={f.fieldId} onClick={() => onSelect(f.fieldId)}
              className={`cursor-pointer rounded-md border p-3 ${selected === f.fieldId
                ? "border-slate-900 bg-slate-50 dark:border-slate-300 dark:bg-slate-800"
                : "border-slate-200 dark:border-slate-700"}`}>
              <div className="flex items-start justify-between gap-3">
                <button className="text-left" aria-pressed={selected === f.fieldId} onClick={() => onSelect(f.fieldId)}>
                  <span className="block font-medium">{f.village}</span>
                  <span className="block text-xs text-slate-500">{f.fieldId}</span>
                </button>
                <RiskBadge d={f} lang={lang} />
              </div>
              <div className="mt-1 text-sm capitalize text-slate-600 dark:text-slate-400">{cropStage(f)}</div>
              <dl className="mt-2 grid grid-cols-3 gap-2 text-sm">
                <div><dt className="text-xs text-slate-500">{L.minC}</dt><dd className="tabular-nums">{f.tminForecast.toFixed(1)}</dd></div>
                <div><dt className="text-xs text-slate-500">{L.pFrost}</dt><dd className="tabular-nums">{Math.round(f.pFrost * 100)}%</dd></div>
                <div><dt className="text-xs text-slate-500">{L.decision}</dt><dd>{actionText(f)}</dd></div>
              </dl>
              {after.length > 0 && (
                <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-100 pt-2 text-xs dark:border-slate-800">
                  {after.map(([k, v]) => (
                    <div key={k} className="flex gap-1"><dt className="text-slate-500">{k}:</dt><dd>{v}</dd></div>
                  ))}
                </dl>
              )}
            </li>
          );
        })}
      </ul>

      {/* md and wider: the full table. */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr className="border-b border-slate-200 dark:border-slate-700">
              <th className="py-2 pr-3 font-medium">{L.field}</th>
              <th className="py-2 pr-3 font-medium">{L.cropStage}</th>
              <th className="py-2 pr-3 text-right font-medium">{L.minC}</th>
              <th className="py-2 pr-3 text-right font-medium">{L.pFrost}</th>
              <th className="py-2 pr-3 font-medium">{L.risk}</th>
              <th className="py-2 pr-3 font-medium">{L.decision}</th>
              <th className="py-2 pr-3 font-medium">{L.whatsapp}</th>
              <th className="py-2 pr-3 font-medium">{L.reply}</th>
              <th className="py-2 font-medium">{L.morning}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((f) => (
              <tr key={f.fieldId} onClick={() => onSelect(f.fieldId)}
                className={`cursor-pointer border-b border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900 ${selected === f.fieldId ? "bg-slate-100 dark:bg-slate-800" : ""}`}>
                <td className="py-2 pr-3">
                  <button className="text-left" onClick={() => onSelect(f.fieldId)}>
                    <div className="font-medium">{f.village}</div>
                    <div className="text-xs text-slate-500">{f.fieldId}</div>
                  </button>
                </td>
                <td className="py-2 pr-3 capitalize">{cropStage(f)}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{f.tminForecast.toFixed(1)}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{Math.round(f.pFrost * 100)}%</td>
                <td className="py-2 pr-3"><RiskBadge d={f} lang={lang} /></td>
                <td className="py-2 pr-3">{actionText(f)}</td>
                <td className="py-2 pr-3">{deliveryText(f) ?? "—"}</td>
                <td className="py-2 pr-3">{replyText(f) ?? "—"}</td>
                <td className="py-2">{morningText(f) ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {fields.length > limit && (
        <button onClick={() => setAll(!all)} className="mt-3 text-sm text-slate-600 underline dark:text-slate-400">
          {all ? L.showFewer : L.showAll(fields.length)}
        </button>
      )}
    </div>
  );
}
