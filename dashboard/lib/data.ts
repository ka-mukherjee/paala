import backtestJson from "@/data/backtest.json";
import preview from "@/data/decisions.preview.json";
import replay from "@/data/decisions.replay.json";
import type { Backtest, FieldDecision, NightSummary } from "./types";

export const API = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
// JSON imports widen tuples to number[]; the file is written by science/backtest.py in this shape.
export const backtest = backtestJson as unknown as Backtest;

/** Where a night's rows come from. "live" needs the deployed API; the other two ship with the app. */
export type View = "live" | "tonight" | "replay";

export const VIEWS: Record<View, { label: string; note: string }> = {
  live: { label: "Live", note: "Decisions and deliveries from the deployed backend." },
  tonight: {
    label: "Tonight's forecast",
    note: "40 demo fields scored on this machine from the live 51-member ECMWF ensemble (scripts/preview_tonight.py). Nothing was sent.",
  },
  replay: {
    label: "Replay: 15 Dec 2024",
    note: "The coldest night in the forecast archive for this belt, replayed from the ECMWF forecast issued the day before. Nothing was sent.",
  },
};

export function pickView(requested: string | undefined): View {
  if (requested === "tonight" || requested === "replay") return requested;
  return API ? "live" : "tonight";
}

export async function loadNight(view: View, night?: string): Promise<FieldDecision[]> {
  if (view === "replay") return replay as FieldDecision[];
  if (view === "tonight" || !API) return preview as FieldDecision[];
  const qs = night ? `?night=${encodeURIComponent(night)}` : "";
  const res = await fetch(`${API}/decisions${qs}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`API ${res.status}`);
  return (await res.json()) as FieldDecision[];
}

export async function loadSummary(days = 14): Promise<NightSummary[] | null> {
  if (!API) return null;
  try {
    const res = await fetch(`${API}/summary?days=${days}`, { cache: "no-store" });
    return res.ok ? ((await res.json()) as NightSummary[]) : null;
  } catch {
    return null;
  }
}
