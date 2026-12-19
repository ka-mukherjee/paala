"""Three checks on how far the backtest's headline can be trusted.

    python science/robustness.py          # after backtest.py, from the same cached data

1. Season split:   calibrate on one winter, score the other, in both directions.
2. Week bootstrap: resample whole weeks to see whether Paala's lead could be luck.
3. Per station:    does the lead come from many stations, or from one or two?

Everything is scored at THRESHOLD and COST_RATIO from backtest.py, with its own functions.

Writes science/output/robustness.json and science/output/robustness.md, and nothing else.
"""

import json
import random
import sys
from statistics import NormalDist
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import backtest as bt  # noqa: E402

OUT = Path(__file__).resolve().parent / "output"
RESAMPLES = 2000
SEED = 2026
PAALA, RULE = "paala", "baseline"  # the names decide_all() uses


def events_of(pairs: list[dict]) -> list[bool]:
    return [p["observed"] <= bt.THRESHOLD for p in pairs]


def season_of(pair: dict) -> int:
    return bt.week_of(pair["date"])[0]


def season_name(season: int) -> str:
    return f"{season}-{(season + 1) % 100:02d}"


def cost(table: dict) -> float:
    """What a farmer spends and loses, in units of one lost crop (L): alerts cost C/L, misses cost 1."""
    return (table["hits"] + table["falseAlarms"]) * bt.COST_RATIO + table["misses"]


def percentile(values: list[float], q: float) -> float:
    """Linear interpolation between the closest ranks; q in 0..100."""
    s = sorted(values)
    pos = (len(s) - 1) * q / 100
    lo = int(pos)
    hi = min(lo + 1, len(s) - 1)
    return s[lo] + (s[hi] - s[lo]) * (pos - lo)


# ---------- 1. season split ----------
def season_split(pairs: list[dict]) -> list[dict]:
    """Fit on one season only, score every other season. No night of the scored season is ever used."""
    seasons = sorted({season_of(p) for p in pairs})
    rows = []
    for fit_on in seasons:
        train = [p for p in pairs if season_of(p) == fit_on]
        cal = bt.fit_linear([p["forecast"] for p in train], [p["observed"] for p in train])
        for score_on in seasons:
            if score_on == fit_on:
                continue
            test = [p for p in pairs if season_of(p) == score_on]
            events = events_of(test)
            probs = [bt.frost_model.frost_probability(p["forecast"], bt.THRESHOLD, cal) for p in test]
            rows.append({"fitOn": season_name(fit_on), "fitPairs": len(train), "calibration": cal,
                         "scoredOn": season_name(score_on), "pairs": len(test), "coldNights": sum(events),
                         **bt.decide_all(test, probs, events, bt.COST_RATIO)})
    return rows


# ---------- 2. week bootstrap ----------
def week_totals(pairs: list[dict], probs: list[float]) -> dict:
    """Per week: both contingency tables and Paala's summed squared error. Weeks add up exactly."""
    events = events_of(pairs)
    out = {}
    for w in sorted({bt.week_of(p["date"]) for p in pairs}):
        idx = [k for k, p in enumerate(pairs) if bt.week_of(p["date"]) == w]
        e = [events[k] for k in idx]
        q = [probs[k] for k in idx]
        out[w] = {PAALA: bt.contingency([x >= bt.COST_RATIO for x in q], e),
                  RULE: bt.contingency([pairs[k]["forecast"] < bt.THRESHOLD for k in idx], e),
                  "squaredError": bt.brier(q, e) * len(idx)}
    return out


def add_up(weeks: list[dict]) -> dict:
    def total(who):
        return {k: sum(w[who][k] for w in weeks) for k in ("hits", "misses", "falseAlarms", "quiet")}
    return {PAALA: total(PAALA), RULE: total(RULE), "squaredError": sum(w["squaredError"] for w in weeks)}


def lead(t: dict) -> dict:
    """Paala minus the rule. Hit rate and Brier skill are None when there is no cold night."""
    table = t[PAALA]
    n = sum(table.values())
    cold = table["hits"] + table["misses"]
    base = cold / n
    return {"value": bt.value_score(t[PAALA], bt.COST_RATIO) - bt.value_score(t[RULE], bt.COST_RATIO),
            "hitRate": (t[PAALA]["hits"] - t[RULE]["hits"]) / cold if cold else None,
            "brierSkill": 1 - t["squaredError"] / n / (base * (1 - base)) if 0 < base < 1 else None}


def draw_weeks(weeks: list, rng: random.Random) -> list:
    """As many whole weeks as there are, with replacement."""
    return [rng.choice(weeks) for _ in weeks]


def week_bootstrap(pairs: list[dict], probs: list[float], resamples: int = RESAMPLES, seed: int = SEED) -> dict:
    totals = week_totals(pairs, probs)
    weeks = list(totals)
    rng = random.Random(seed)
    leads = [lead(add_up([totals[w] for w in draw_weeks(weeks, rng)])) for _ in range(resamples)]
    point = lead(add_up(list(totals.values())))
    cold = {w: t[PAALA]["hits"] + t[PAALA]["misses"] for w, t in totals.items()}
    out = {"resamples": resamples, "seed": seed, "weeks": len(weeks),
           "weeksWithColdNights": sum(c > 0 for c in cold.values()),
           "coldNightsInTopTwoWeeks": sum(sorted(cold.values())[-2:])}
    for k in ("value", "hitRate", "brierSkill"):
        vs = [r[k] for r in leads if r[k] is not None]
        out[k] = {"point": point[k], "usable": len(vs),
                  **({f"p{q}": percentile(vs, q) for q in (5, 50, 95)} if vs else {})}
    out["shareValueAhead"] = sum(r["value"] > 0 for r in leads) / resamples
    out["shareValueTied"] = sum(r["value"] == 0 for r in leads) / resamples
    return out


# ---------- 3. per station ----------
def per_station(stations: list[dict], pairs: list[dict], probs: list[float]) -> dict:
    """Both tables per station, and how much of the headline survives without the strongest ones.

    Stations are compared on cost, because value is undefined without a cold night while false
    alarms there still cost money. With cold nights, lower cost and higher value are the same order.
    """
    rows = []
    for st in stations:
        idx = [k for k, p in enumerate(pairs) if p["station"] == st["id"]]
        mine = [pairs[k] for k in idx]
        events = events_of(mine)
        d = bt.decide_all(mine, [probs[k] for k in idx], events, bt.COST_RATIO)
        saved = cost(d[RULE]) - cost(d[PAALA])
        rows.append({"id": st["id"], "name": st["name"], "pairs": len(mine), "coldNights": sum(events),
                     PAALA: d[PAALA], RULE: d[RULE], "saved": round(saved, 6),
                     "verdict": "ties" if abs(saved) < 1e-9 else "beats" if saved > 0 else "trails"})
    for r in rows:
        if not r["coldNights"]:
            r[PAALA]["value"] = r[RULE]["value"] = None

    def without(ids: set) -> dict:
        keep = [k for k, p in enumerate(pairs) if p["station"] not in ids]
        mine = [pairs[k] for k in keep]
        d = bt.decide_all(mine, [probs[k] for k in keep], events_of(mine), bt.COST_RATIO)
        return {"paala": d[PAALA]["value"], "baseline": d[RULE]["value"], "coldNights": sum(events_of(mine))}

    top = sorted(rows, key=lambda r: -r["saved"])[:2]
    return {"stations": rows,
            "count": {v: sum(r["verdict"] == v for r in rows) for v in ("beats", "ties", "trails")},
            "saved": round(sum(r["saved"] for r in rows), 6),
            "top": [{"name": r["name"], "saved": r["saved"]} for r in top],
            "withoutTopOne": without({r["id"] for r in top[:1]}),
            "withoutTopTwo": without({r["id"] for r in top})}


# ---------- report ----------
def pct(v) -> str:
    return "n/a" if v is None else f"{v * 100:.0f}%"


def num(v, digits: int = 3) -> str:
    return "n/a" if v is None else f"{v:.{digits}f}"


def report(r: dict) -> str:
    h, split, boot, per = r["headline"], r["seasonSplit"], r["weekBootstrap"], r["perStation"]
    v, hr, bs = boot["value"], boot["hitRate"], boot["brierSkill"]
    top = " and ".join(t["name"] for t in per["top"])
    one, two = per["withoutTopOne"], per["withoutTopTwo"]

    def season_line(s: dict) -> str:
        p, b = s[PAALA]["value"], s[RULE]["value"]
        verdict = "beats" if p > b else "ties with" if p == b else "does worse than"
        both = ", and both do worse than never irrigating" if p < 0 and b < 0 else ""
        return (f"on {s['scoredOn']} ({s['coldNights']} cold nights) Paala {verdict} the rule "
                f"({num(p)} against {num(b)}){both}")

    luck = ("a range that includes zero, so **this data cannot rule out that the lead is luck**"
            if v["p5"] <= 0 <= v["p95"] else
            "a range above zero but a wide one, so the direction is better supported than the size"
            if v["p5"] > 0 else "a range below zero, so **the rule is ahead**")
    summary = [
        f"**Is the lead luck?** Redrawing whole weeks at random {boot['resamples']:,} times, Paala's economic value "
        f"beats the simple rule's in {pct(boot['shareValueAhead'])} of them; the lead is {num(v['p5'])} to "
        f"{num(v['p95'])} in the middle 90%, {luck}.",
        "**Does it hold in a winter it never saw?** Calibrated on the other season only, "
        + "; ".join(season_line(s) for s in sorted(split, key=lambda s: -s["coldNights"])) + ".",
        f"**Is it true everywhere?** Paala beats the rule at {per['count']['beats']} of {len(per['stations'])} "
        f"stations, ties at {per['count']['ties']} and trails at {per['count']['trails']}. Without {top}, its value "
        f"is {num(two['paala'])} against {num(two['baseline'])}"
        + (", so **two stations carry the headline**." if two["paala"] - two["baseline"] < 0.25 * v["point"] else "."),
        f"**How much evidence is there?** {h['coldNights']} cold nights, of which {boot['coldNightsInTopTwoWeeks']} "
        "fell in just two weeks: enough to say Paala looks better than the rule, not to say by how much.",
    ]
    lines = [
        "# Robustness of the backtest", "", *[f"- {x}" for x in summary], "",
        f"All numbers: event = station minimum ≤ {bt.THRESHOLD} °C, C/L = {bt.COST_RATIO}, the same "
        f"{h['pairs']} station-nights as [`backtest.md`](backtest.md). \"Rule\" = alert when the raw forecast "
        f"minimum is below {bt.THRESHOLD} °C. Reproduce with `python science/robustness.py`.", "",
        "**What the lead consists of.** The calibration is one line with one error size for all stations, so at "
        f"C/L = {bt.COST_RATIO} Paala amounts to alerting when the forecast is below about "
        f"{h['equivalentCutoff']:.1f} °C instead of {bt.THRESHOLD} °C. Its gain over the rule is choosing that "
        "cut-off from forecast error and cost, not seeing cold nights the forecast missed.", "",
        "## 1. Season split (out of time)", "",
        "The calibration is fitted on one winter and scored on the other, which it never saw. Winter 2023-24 is "
        "February 2024 only, because the forecast archive starts there.", "",
        "| Fitted on → scored on | Model | Pairs | Cold nights | Hits | Misses | False alarms | Hit rate "
        "| False-alarm ratio | Brier | Value |", "|---|---|---|---|---|---|---|---|---|---|---|",
    ]
    for s in split:
        for who, name in ((PAALA, "Paala"), (RULE, "Rule")):
            m = s[who]
            lines.append(f"| {s['fitOn']} → {s['scoredOn']} | {name} | {s['pairs']} | {s['coldNights']} | "
                         f"{m['hits']} | {m['misses']} | {m['falseAlarms']} | {pct(m['hitRate'])} | "
                         f"{pct(m['falseAlarmRatio'])} | {num(m['brier'], 4)} | {num(m['value'])} |")
    lines += ["", "Calibrations: " + "; ".join(
        f"{s['fitOn']}: observed = {s['calibration']['a']} + {s['calibration']['b']} × forecast, "
        f"σ = {s['calibration']['sigma']} °C ({s['fitPairs']} pairs)" for s in split) + ".", "",
        "## 2. Week bootstrap", "",
        f"{boot['resamples']:,} resamples of {boot['weeks']} whole weeks (all stations together, with "
        f"replacement, seed {boot['seed']}), on the leave-one-week-out probabilities. Whole weeks, because "
        "neighbouring nights and stations share the same cold spell. The calibration is not refitted in each "
        "resample, so its own small uncertainty is left out.", "",
        "| Quantity | Backtest | 5th percentile | Median | 95th percentile |", "|---|---|---|---|---|",
        *[f"| {name} | {num(m['point'])} | {num(m['p5'])} | {num(m['p50'])} | {num(m['p95'])} |" for name, m in
          (("Value: Paala − rule", v), ("Hit rate: Paala − rule", hr), ("Brier skill vs climatology", bs))], "",
        f"Paala's value beats the rule's in {boot['shareValueAhead'] * 100:.1f}% of resamples and ties in "
        f"{boot['shareValueTied'] * 100:.1f}%.", ""]
    undefined = boot["resamples"] - hr["usable"]
    if undefined:
        lines += [f"{undefined} resamples had no cold night; hit rate and Brier skill leave them out.", ""]
    lines += [
        "## 3. Per station", "",
        "\"Net gain\" is what Paala saves compared with the rule, in units of one lost crop: an alert costs "
        f"{bt.COST_RATIO}, a missed cold night costs 1. Value needs at least one cold night, so it is n/a elsewhere.",
        "", "| Station | Pairs | Cold nights | Hits: Paala / rule | False alarms: Paala / rule "
        "| Value: Paala / rule | Net gain | Paala… |", "|---|---|---|---|---|---|---|---|"]
    for s in sorted(per["stations"], key=lambda s: (-s["coldNights"], -s["saved"], s["name"])):
        p, b = s[PAALA], s[RULE]
        lines.append(f"| {s['name']} | {s['pairs']} | {s['coldNights']} | {p['hits']} / {b['hits']} | "
                     f"{p['falseAlarms']} / {b['falseAlarms']} | {num(p['value'])} / {num(b['value'])} | "
                     f"{s['saved']:+.1f} | {s['verdict']} |")
    lines += ["", "**Does one station drive the headline?**", "",
              "| Stations scored | Cold nights | Value: Paala | Value: rule |", "|---|---|---|---|",
              f"| All | {h['coldNights']} | {num(h['paalaValue'])} | {num(h['ruleValue'])} |",
              f"| Without {per['top'][0]['name']} | {one['coldNights']} | {num(one['paala'])} | {num(one['baseline'])} |",
              f"| Without {top} | {two['coldNights']} | {num(two['paala'])} | {num(two['baseline'])} |", ""]
    return "\n".join(lines)


def rounded(x):
    if isinstance(x, dict):
        return {k: rounded(v) for k, v in x.items()}
    if isinstance(x, list):
        return [rounded(v) for v in x]
    return round(x, 4) if isinstance(x, float) else x


def main() -> None:
    stations, pairs = bt.build_pairs()
    if not pairs:
        sys.exit("no data; run science/backtest.py first")
    probs, _ = bt.leave_one_week_out(pairs, bt.THRESHOLD)
    d = bt.decide_all(pairs, probs, events_of(pairs), bt.COST_RATIO)
    cal = bt.fit_linear([p["forecast"] for p in pairs], [p["observed"] for p in pairs])
    result = {
        "threshold": bt.THRESHOLD, "costRatio": bt.COST_RATIO,
        "headline": {"pairs": len(pairs), "coldNights": sum(events_of(pairs)),
                     "paalaValue": d[PAALA]["value"], "ruleValue": d[RULE]["value"],
                     "equivalentCutoff": (bt.THRESHOLD - NormalDist().inv_cdf(bt.COST_RATIO) * cal["sigma"]
                                          - cal["a"]) / cal["b"]},
        "seasonSplit": season_split(pairs),
        "weekBootstrap": week_bootstrap(pairs, probs),
        "perStation": per_station(stations, pairs, probs),
    }
    OUT.mkdir(exist_ok=True)
    (OUT / "robustness.json").write_text(json.dumps(rounded(result), indent=2) + "\n", encoding="utf-8")
    (OUT / "robustness.md").write_text(report(result), encoding="utf-8")
    print(report(result))


if __name__ == "__main__":
    main()
