"use client";

import { useState } from "react";
import type { FieldDecision } from "@/lib/types";
import { RiskBadge, riskLevel } from "./RiskBadge";

const ACTION_TEXT: Record<string, string> = {
  ALERT: "Alert", UPDATE: "Late alert (5 PM)", ALL_CLEAR: "All-clear", QUIET: "Silent",
};

type Props = { fields: FieldDecision[]; selected: string | null; onSelect: (id: string) => void };

/** Every field tonight, riskiest first: what was decided and what happened to the message. */
export function AlertLog({ fields, selected, onSelect }: Props) {
  const [all, setAll] = useState(false);
  // Riskiest first by level, then probability (a 0.5 C/L field can be riskier than a higher-P 0.3 one).
  const rank = (f: FieldDecision) => ({ high: 2, watch: 1, low: 0 })[riskLevel(f)] + (f.delivery || f.reply ? 3 : 0);
  const ordered = [...fields].sort((a, b) => rank(b) - rank(a) || b.pFrost - a.pFrost);
  // Fields needing attention, plus enough quiet ones to fill a screen; the rest behind a toggle.
  const limit = Math.max(8, ordered.filter((f) => rank(f) > 0).length);
  const shown = all ? ordered : ordered.slice(0, limit);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase text-slate-500">
          <tr className="border-b border-slate-200 dark:border-slate-700">
            <th className="py-2 pr-3 font-medium">Field</th>
            <th className="py-2 pr-3 font-medium">Crop · stage</th>
            <th className="py-2 pr-3 text-right font-medium">Min °C</th>
            <th className="py-2 pr-3 text-right font-medium">P(frost)</th>
            <th className="py-2 pr-3 font-medium">Risk</th>
            <th className="py-2 pr-3 font-medium">Decision</th>
            <th className="py-2 pr-3 font-medium">WhatsApp</th>
            <th className="py-2 pr-3 font-medium">Reply</th>
            <th className="py-2 font-medium">Morning</th>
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
              <td className="py-2 pr-3 capitalize">{f.crop} · {f.stage}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{f.tminForecast.toFixed(1)}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{Math.round(f.pFrost * 100)}%</td>
              <td className="py-2 pr-3"><RiskBadge d={f} /></td>
              <td className="py-2 pr-3">{ACTION_TEXT[f.action] ?? f.action}</td>
              <td className="py-2 pr-3">{f.delivery ?? "—"}{f.voice ? " 🔊" : ""}</td>
              <td className="py-2 pr-3">{f.reply === "1" ? "Irrigated" : f.reply === "2" ? "Couldn't" : "—"}</td>
              <td className="py-2">{f.morningFrost == null ? "—" : f.morningFrost ? "Frost" : "No frost"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {fields.length > limit && (
        <button onClick={() => setAll(!all)} className="mt-3 text-sm text-slate-600 underline dark:text-slate-400">
          {all ? "Show fewer" : `Show all ${fields.length} fields`}
        </button>
      )}
    </div>
  );
}
