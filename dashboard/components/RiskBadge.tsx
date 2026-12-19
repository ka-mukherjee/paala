import { t, type Lang } from "@/lib/i18n";
import type { FieldDecision } from "@/lib/types";

export type RiskLevel = "high" | "watch" | "low";

/** Inside this distance below C/L a quiet field could still be alerted at the 5 PM re-check. */
const WATCH_BAND = 0.15;
/** A 1-in-5 frost night deserves an officer's eye even where irrigating isn't worth it for the farmer. */
const WATCH_ABSOLUTE = 0.2;

/**
 * How worried an officer should be about this field tonight.
 * high  = the cost-loss rule says protect (an alert was or would be sent)
 * watch = quiet, but near the line (5 PM could flip it) or a real chance of frost anyway
 * low   = frost unlikely
 */
export function riskLevel(d: Pick<FieldDecision, "pFrost" | "costRatio" | "action">): RiskLevel {
  if (d.action === "ALERT" || d.action === "UPDATE" || d.pFrost >= d.costRatio) return "high";
  if (d.pFrost >= Math.max(0.05, Math.min(d.costRatio - WATCH_BAND, WATCH_ABSOLUTE))) return "watch";
  return "low";
}

// Status palette (reserved for state, never reused as a series colour); always shown with a text label.
export const RISK_STYLE: Record<RiskLevel, { label: string; badge: string; dot: string; icon: string }> = {
  high: { label: "Protect", badge: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200", dot: "#dc3c3d", icon: "▲" },
  watch: { label: "Watch", badge: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200", dot: "#fbb315", icon: "●" },
  low: { label: "Low", badge: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200", dot: "#0aac23", icon: "▼" },
};

export function RiskBadge({ d, lang = "en" }: { d: Pick<FieldDecision, "pFrost" | "costRatio" | "action">; lang?: Lang }) {
  const level = riskLevel(d);
  const s = RISK_STYLE[level];
  return (
    <span className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ${s.badge}`}>
      <span aria-hidden>{s.icon}</span>
      {t(lang).risk[level]}
    </span>
  );
}
