import type { Calibration, FieldDecision } from "@/lib/types";
import { t, type Lang } from "@/lib/i18n";
import { messageText } from "@/lib/messages";
import { RiskBadge } from "./RiskBadge";
import { Rich } from "./Rich";

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{n}</span>
      <div>
        <div className="text-sm font-medium">{title}</div>
        <div className="text-sm text-slate-600 dark:text-slate-400">{children}</div>
      </div>
    </li>
  );
}

/** The decision for one field, step by step: the same chain the Lambda ran. */
export function WhyPanel({ d, cal, pairs, lang }: { d: FieldDecision | null; cal: Calibration; pairs: number; lang: Lang }) {
  const T = t(lang);
  const W = T.why;
  if (!d) return <p className="text-sm text-slate-500">{W.pick}</p>;
  const corrected = cal.a + cal.b * d.tminForecast;
  const sigma = Math.max(cal.sigma, d.tminSpread ?? 0);
  const ensemble = d.membersTotal > 1;
  const text = messageText(d.action, d.pFrost);
  const alerted = d.action === "ALERT" || d.action === "UPDATE";
  const gloss = text ? W.gloss(d.action, d.pFrost) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{d.village}</span>
        <span className="text-xs text-slate-500">{d.fieldId} · {W.cell} {d.cellId}</span>
        <RiskBadge d={d} lang={lang} />
      </div>
      <ol className="space-y-3">
        <Step n={1} title={W.stageTitle}>
          <Rich text={W.stage({ crop: T.cropFull(d.crop), stage: T.stage(d.stage), das: d.daysAfterSowing, threshold: d.threshold })} />
        </Step>
        <Step n={2} title={W.forecastTitle(d.membersTotal, ensemble)}>
          <Rich text={W.forecast({
            tmin: d.tminForecast, spread: d.tminSpread, ensemble, below: d.membersBelow, total: d.membersTotal, threshold: d.threshold,
          })} />
        </Step>
        <Step n={3} title={W.biasTitle}>
          <Rich text={W.bias({ a: cal.a, b: cal.b, tmin: d.tminForecast, corrected, sigma, pairs: pairs.toLocaleString("en-IN") })} />
        </Step>
        <Step n={4} title={W.chanceTitle}>
          <Rich text={W.chance(d.threshold, d.pFrost, d.recheckPFrost)} />
        </Step>
        <Step n={5} title={W.costTitle}>
          <Rich text={W.cost({
            costRatio: d.costRatio, pFrost: d.pFrost, cannotIrrigate: d.canIrrigate === false,
            verdict: alerted ? "alert" : d.action === "ALL_CLEAR" ? "allClear" : "silent",
            first: d.firstAction && d.firstAction !== d.action ? T.actions[d.firstAction] : null,
          })} />
        </Step>
      </ol>

      <div className="rounded-md bg-slate-50 p-3 dark:bg-slate-900">
        <div className="mb-1 text-xs uppercase tracking-wide text-slate-500">{W.messageHeading}</div>
        {text ? (
          <>
            <p className="text-sm" lang="hi">{text}</p>
            {gloss && <p className="mt-1 text-xs text-slate-500">{gloss}</p>}
          </>
        ) : (
          <p className="text-sm text-slate-600 dark:text-slate-400">{W.noMessage}</p>
        )}
        {(d.delivery || d.reply || d.morningFrost != null) && (
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
            {d.delivery && <Rich text={W.delivery(T.delivery(d.delivery), !!d.voice)} />}
            {d.reply && <Rich text={W.reply(d.reply === "1")} />}
            {d.morningFrost != null && <Rich text={W.morning(d.morningFrost)} />}
          </p>
        )}
      </div>
    </div>
  );
}
