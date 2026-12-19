import Link from "next/link";
import type { NightSummary } from "@/lib/types";

/** Last two weeks at a glance (live backend only): how many alerts, and what farmers told us back. */
export function NightHistory({ nights }: { nights: NightSummary[] }) {
  if (!nights.length) return null;
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
      <h2 className="mb-2 font-semibold">Last {nights.length} nights</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr className="border-b border-slate-200 dark:border-slate-700">
              {["Night", "Fields", "Alerts", "All-clear", "Delivered", "Irrigated", "Couldn't", "Frost seen", "No frost"].map((h) => (
                <th key={h} className="py-2 pr-3 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {nights.map((n) => (
              <tr key={n.nightDate} className="border-b border-slate-100 dark:border-slate-800">
                <td className="py-2 pr-3"><Link className="underline" href={`/?view=live&night=${n.nightDate}`}>{n.nightDate}</Link></td>
                <td className="py-2 pr-3">{n.fields}</td>
                <td className="py-2 pr-3">{n.alerts}</td>
                <td className="py-2 pr-3">{n.allClear}</td>
                <td className="py-2 pr-3">{n.delivered}/{n.sent}</td>
                <td className="py-2 pr-3">{n.irrigated}</td>
                <td className="py-2 pr-3">{n.couldNot}</td>
                <td className="py-2 pr-3">{n.frostSeen}</td>
                <td className="py-2">{n.noFrost}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
