import type { Calibration, FieldDecision } from "@/lib/types";
import { CROP_LABEL, messageGloss, messageText } from "@/lib/messages";
import { RiskBadge } from "./RiskBadge";

const pct = (p: number) => `${Math.round(p * 100)}%`;
const deg = (t: number) => `${t.toFixed(1)} °C`;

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
export function WhyPanel({ d, cal, pairs }: { d: FieldDecision | null; cal: Calibration; pairs: number }) {
  if (!d) return <p className="text-sm text-slate-500">Select a field on the map or in the log.</p>;
  const corrected = cal.a + cal.b * d.tminForecast;
  const sigma = Math.max(cal.sigma, d.tminSpread ?? 0);
  const ensemble = d.membersTotal > 1;
  const text = messageText(d.action, d.pFrost);
  const alerted = d.action === "ALERT" || d.action === "UPDATE";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{d.village}</span>
        <span className="text-xs text-slate-500">{d.fieldId} · cell {d.cellId}</span>
        <RiskBadge d={d} />
      </div>
      <ol className="space-y-3">
        <Step n={1} title="Crop stage sets the danger temperature">
          {CROP_LABEL[d.crop] ?? d.crop}, <b>{d.stage}</b>
          {d.daysAfterSowing != null && <> (day {d.daysAfterSowing} after sowing)</>}: damage once the 2 m
          minimum falls to <b>{deg(d.threshold)}</b>. Leaves run 2–4 °C colder than the sensor on a clear night.
        </Step>
        <Step n={2} title={ensemble ? `${d.membersTotal} ECMWF ensemble members` : "ECMWF forecast (day before)"}>
          Tonight&apos;s minimum: <b>{deg(d.tminForecast)}</b>
          {ensemble && d.tminSpread != null && <> ± {d.tminSpread.toFixed(1)} °C spread</>}.
          {ensemble && <> {d.membersBelow} of {d.membersTotal} members go below {deg(d.threshold)}.</>}
        </Step>
        <Step n={3} title="Corrected for this region's forecast bias">
          {cal.a.toFixed(2)} + {cal.b.toFixed(2)} × {d.tminForecast.toFixed(1)} = <b>{deg(corrected)}</b>, typically
          off by ±{sigma.toFixed(1)} °C (fitted on {pairs.toLocaleString("en-IN")} station-nights).
        </Step>
        <Step n={4} title="Calibrated chance of frost">
          P(minimum ≤ {deg(d.threshold)}) = <b>{pct(d.pFrost)}</b>
          {d.recheckPFrost != null && <> · 5 PM re-check: {pct(d.recheckPFrost)}</>}
        </Step>
        <Step n={5} title="Cost-loss rule">
          Irrigating costs {pct(d.costRatio)} of the crop it protects
          {d.canIrrigate === false && " (no irrigation here, so protection costs more)"}. Alert only if
          P ≥ {pct(d.costRatio)}: {pct(d.pFrost)} {d.pFrost >= d.costRatio ? "≥" : "<"} {pct(d.costRatio)} →{" "}
          <b>{alerted ? "send the alert" : d.action === "ALL_CLEAR" ? "stand the alert down" : "stay silent tonight"}</b>
          {d.firstAction && d.firstAction !== d.action && <> (2:30 PM said {d.firstAction})</>}.
        </Step>
      </ol>

      <div className="rounded-md bg-slate-50 p-3 dark:bg-slate-900">
        <div className="mb-1 text-xs uppercase tracking-wide text-slate-500">WhatsApp to the farmer</div>
        {text ? (
          <>
            <p className="text-sm" lang="hi">{text}</p>
            <p className="mt-1 text-xs text-slate-500">{messageGloss(d.action, d.pFrost)} Plus a Hindi voice note.</p>
          </>
        ) : (
          <p className="text-sm text-slate-600 dark:text-slate-400">No message tonight. Paala stays silent when protecting isn&apos;t worth it.</p>
        )}
        {(d.delivery || d.reply || d.morningFrost != null) && (
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
            {d.delivery && <>Delivery: <b>{d.delivery}</b>{d.voice && " (with voice note)"}. </>}
            {d.reply && <>Reply: <b>{d.reply === "1" ? "irrigated" : "couldn't irrigate"}</b>. </>}
            {d.morningFrost != null && <>Next morning: <b>{d.morningFrost ? "frost seen" : "no frost"}</b>.</>}
          </p>
        )}
      </div>
    </div>
  );
}
