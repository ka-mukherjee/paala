"""Fit the frost-probability calibration and score it out of sample on two winters.

    python science/backtest.py            # a few minutes the first time, then from cache

Truth is NOAA GSOD station minimums; the forecast is ECMWF IFS one day ahead (Open-Meteo
Previous Runs). The probability model is backend/src/notify/frost_model.py, the exact code
the Lambda runs.

Data window: Open-Meteo's ECMWF IFS archive starts in early 2024 and the GSOD archive on AWS
ends on 24 August 2025, so the usable nights are the end of winter 2023-24 and all of 2024-25.
Stations are the farm plains (below 400 m). Every week is scored by a calibration fitted on the
other weeks (leave-one-week-out), so no night is ever judged by a model that saw it. The
shipped calibration is then fitted on all nights.

Writes:
    science/output/calibration.json  -> also copied to backend/src/notify/ (the Lambda reads it)
    science/output/backtest.json     -> also copied to dashboard/data/ (the Backtest page)
    science/output/backtest.md       -> the headline numbers
"""

import json
import math
import shutil
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend" / "src" / "notify"))
import frost_model  # noqa: E402

import data_sources  # noqa: E402

OUT = Path(__file__).resolve().parent / "output"
WINTERS = [(date(2023, 12, 1), date(2024, 2, 29)), (date(2024, 12, 1), date(2025, 2, 28))]
SPAN = (WINTERS[0][0], WINTERS[-1][1])
# Headline event: station minimum at or below 4 deg C, IMD's cold-wave threshold for the plains.
# Weather stations sit in towns, and open fields run colder still, so a 4 deg C town minimum is a
# ground-frost night in the fields. (Only 8 of ~2,300 station-nights reached 2 deg C: too few to score.)
THRESHOLD = 4.0
THRESHOLDS = [0.0, 1.0, 2.0, 3.0, 4.0]  # all reported, since crop stages use 0-3 deg C
COST_RATIO = 0.3    # C / L used for the headline decision numbers (the Lambda's default)
MAX_STATIONS = 30
MIN_PAIRS = 60      # of 90 nights, so a station with long gaps does not count


# ---------- statistics (pure functions, tested in tests/test_backtest.py) ----------
def fit_linear(xs: list[float], ys: list[float]) -> dict:
    """Least squares y = a + b x; sigma is the residual standard deviation."""
    n = len(xs)
    mx, my = sum(xs) / n, sum(ys) / n
    sxx = sum((x - mx) ** 2 for x in xs)
    b = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sxx
    a = my - b * mx
    sigma = math.sqrt(sum((y - a - b * x) ** 2 for x, y in zip(xs, ys)) / (n - 2))
    return {"a": round(a, 3), "b": round(b, 3), "sigma": round(sigma, 3)}


def brier(probs: list[float], events: list[bool]) -> float:
    return sum((p - e) ** 2 for p, e in zip(probs, events)) / len(probs)


def contingency(alerts: list[bool], events: list[bool]) -> dict:
    hits = sum(a and e for a, e in zip(alerts, events))
    false_alarms = sum(a and not e for a, e in zip(alerts, events))
    misses = sum(e and not a for a, e in zip(alerts, events))
    return {"hits": hits, "misses": misses, "falseAlarms": false_alarms,
            "quiet": len(alerts) - hits - misses - false_alarms}


def scores(table: dict) -> dict:
    h, m, f = table["hits"], table["misses"], table["falseAlarms"]
    return {"hitRate": h / (h + m) if h + m else None,
            "falseAlarmRatio": f / (h + f) if h + f else None}


def value_score(table: dict, cost_ratio: float) -> float:
    """Relative economic value (Richardson 2000), in units of the loss L per night.

    1 = as good as a perfect forecast, 0 = no better than always or never protecting
    (whichever is cheaper), below 0 = worse than that.
    """
    n = sum(table.values())
    base_rate = (table["hits"] + table["misses"]) / n
    expense = ((table["hits"] + table["falseAlarms"]) * cost_ratio + table["misses"]) / n
    climate = min(cost_ratio, base_rate)
    perfect = base_rate * cost_ratio
    return (climate - expense) / (climate - perfect) if climate > perfect else 0.0


def reliability(probs: list[float], events: list[bool], bins: int = 10) -> list[dict]:
    """Forecast probability vs how often frost actually happened, per probability bin."""
    out = []
    for i in range(bins):
        lo, hi = i / bins, (i + 1) / bins
        idx = [k for k, p in enumerate(probs) if lo <= p < hi or (i == bins - 1 and p == 1.0)]
        if idx:
            out.append({"bin": [lo, hi], "n": len(idx),
                        "forecast": round(sum(probs[k] for k in idx) / len(idx), 3),
                        "observed": round(sum(events[k] for k in idx) / len(idx), 3)})
    return out


def in_winter(d: date) -> bool:
    return any(start <= d <= end for start, end in WINTERS)


def week_of(d: date) -> tuple[int, int]:
    """(season, week of season): the hold-out unit for cross-validation."""
    season = d.year if d.month >= 12 else d.year - 1
    return season, (d - date(season, 12, 1)).days // 7


def leave_one_week_out(pairs: list[dict], threshold: float) -> tuple[list[float], dict]:
    """Out-of-sample probability for every pair, plus the calibration used for each week.

    Whole weeks are held out together (all stations), because neighbouring nights and
    stations share weather and would otherwise leak into the fit.
    """
    probs = [0.0] * len(pairs)
    fits = {}
    for w in sorted({week_of(p["date"]) for p in pairs}):
        train = [p for p in pairs if week_of(p["date"]) != w]
        fits[w] = fit_linear([p["forecast"] for p in train], [p["observed"] for p in train])
        for k, p in enumerate(pairs):
            if week_of(p["date"]) == w:
                probs[k] = frost_model.frost_probability(p["forecast"], threshold, fits[w])
    return probs, fits


# ---------- data ----------
def build_pairs() -> tuple[list[dict], list[dict]]:
    """(station list, pairs) where each pair is one station-day: forecast min vs observed min."""
    stations, pairs = [], []
    for st in data_sources.candidate_stations():
        obs = data_sources.gsod_minimums(st["id"], [2023, 2024, 2025])
        obs = {d: v for d, v in obs.items() if in_winter(d)}
        if len(obs) < MIN_PAIRS:
            continue
        try:
            fc = data_sources.forecast_minimums(st["id"], st["lat"], st["lon"], *SPAN)
        except Exception as e:  # one station's API hiccup must not sink the backtest
            print(f"skip {st['name']}: {e}")
            continue
        days = [d for d in sorted(obs) if d in fc]
        if len(days) < MIN_PAIRS:
            continue
        stations.append({**st, "pairs": len(days), "frostNights": sum(obs[d] <= THRESHOLD for d in days)})
        pairs += [{"station": st["id"], "date": d, "forecast": fc[d], "observed": obs[d]} for d in days]
        print(f"{st['name']:<28} {len(days):>4} pairs, {stations[-1]['frostNights']:>3} frost nights")
        if len(stations) == MAX_STATIONS:
            break
    return stations, pairs


def decide_all(pairs: list[dict], probs: list[float], events: list[bool], cost_ratio: float,
               threshold: float = THRESHOLD) -> dict:
    paala = contingency([q >= cost_ratio for q in probs], events)
    baseline = contingency([p["forecast"] < threshold for p in pairs], events)
    return {
        "paala": {**paala, **scores(paala), "brier": brier(probs, events),
                  "value": value_score(paala, cost_ratio)},
        "baseline": {**baseline, **scores(baseline),
                     "brier": brier([float(p["forecast"] < threshold) for p in pairs], events),
                     "value": value_score(baseline, cost_ratio)},
    }


def by_threshold(pairs: list[dict]) -> list[dict]:
    """Headline numbers at each danger temperature the crop stages use."""
    rows = []
    for theta in THRESHOLDS:
        events = [p["observed"] <= theta for p in pairs]
        probs, _ = leave_one_week_out(pairs, theta)
        d = decide_all(pairs, probs, events, COST_RATIO, theta)
        rows.append({"threshold": theta, "frostNights": sum(events),
                     **{who: {k: (round(v, 3) if isinstance(v, float) else v)
                              for k, v in d[who].items() if k in ("hitRate", "falseAlarmRatio", "brier", "value")}
                        for who in ("paala", "baseline")}})
    return rows


def main() -> None:
    stations, pairs = build_pairs()
    if not pairs:
        sys.exit("no station had enough data; check the network and science/data/raw/")
    events = [p["observed"] <= THRESHOLD for p in pairs]
    probs, fits = leave_one_week_out(pairs, THRESHOLD)
    shipped = fit_linear([p["forecast"] for p in pairs], [p["observed"] for p in pairs])
    result = decide_all(pairs, probs, events, COST_RATIO)
    print(f"{len(stations)} stations, {len(pairs)} station-nights")

    n = len(pairs)
    base_rate = sum(events) / n
    raw_bias = sum(p["forecast"] - p["observed"] for p in pairs) / n
    raw_mae = sum(abs(p["forecast"] - p["observed"]) for p in pairs) / n
    cal_mae = sum(abs(fits[week_of(p["date"])]["a"] + fits[week_of(p["date"])]["b"] * p["forecast"]
                      - p["observed"]) for p in pairs) / n

    curve = []
    for k in range(1, 20):
        d = decide_all(pairs, probs, events, k / 20)
        curve.append({"costRatio": k / 20, "paala": round(d["paala"]["value"], 3),
                      "baseline": round(d["baseline"]["value"], 3)})

    def clean(m: dict) -> dict:
        return {k: (round(v, 3) if isinstance(v, float) else v) for k, v in m.items()}

    now = datetime.now(timezone(timedelta(hours=5, minutes=30))).isoformat(timespec="seconds")
    dates = sorted(p["date"] for p in pairs)
    calibration = {**shipped, "fittedOn": f"{dates[0]}..{dates[-1]} (Dec-Feb)", "pairs": n,
                   "stations": len(stations), "model": data_sources.MODEL, "generatedAt": now}
    backtest = {
        "generatedAt": now, "model": data_sources.MODEL, "lead": "day-ahead (Open-Meteo previous_day1)",
        "truth": "NOAA GSOD daily minimum", "method": "leave-one-week-out cross-validation",
        "threshold": THRESHOLD, "costRatio": COST_RATIO,
        "period": {"from": str(dates[0]), "to": str(dates[-1]), "pairs": n,
                   "frostNights": sum(events), "baseRate": round(base_rate, 3)},
        "byThreshold": by_threshold(pairs),
        "calibration": shipped,
        "calibrationRange": {k: [min(f[k] for f in fits.values()), max(f[k] for f in fits.values())]
                             for k in ("a", "b", "sigma")},
        "temperature": {"rawBias": round(raw_bias, 2), "rawMae": round(raw_mae, 2),
                        "calibratedMae": round(cal_mae, 2)},
        "paala": clean(result["paala"]), "baseline": clean(result["baseline"]),
        "brierSkillVsClimatology": round(1 - result["paala"]["brier"] / (base_rate * (1 - base_rate)), 3),
        "reliability": reliability(probs, events),
        "valueCurve": curve,
        "stations": [{k: st[k] for k in ("id", "name", "lat", "lon", "pairs", "frostNights")}
                     for st in stations],
    }

    OUT.mkdir(exist_ok=True)
    (OUT / "calibration.json").write_text(json.dumps(calibration, indent=2) + "\n", encoding="utf-8")
    (OUT / "backtest.json").write_text(json.dumps(backtest, indent=2) + "\n", encoding="utf-8")
    shutil.copy(OUT / "calibration.json", ROOT / "backend" / "src" / "notify" / "calibration.json")
    (ROOT / "dashboard" / "data").mkdir(parents=True, exist_ok=True)
    shutil.copy(OUT / "backtest.json", ROOT / "dashboard" / "data" / "backtest.json")
    (OUT / "backtest.md").write_text(report(backtest), encoding="utf-8")
    print(report(backtest))


def report(b: dict) -> str:
    def pct(v):
        return "n/a" if v is None else f"{v * 100:.0f}%"

    p, base, per = b["paala"], b["baseline"], b["period"]
    return "\n".join([
        f"# Backtest: {per['from']} to {per['to']} (Dec-Feb nights), {b['method']}",
        "",
        f"{len(b['stations'])} NOAA GSOD plains stations (below 400 m) across north-west and central India; "
        f"{per['pairs']} station-nights, {per['frostNights']} with a minimum at or below "
        f"{b['threshold']} °C (base rate {pct(per['baseRate'])}). Forecast: {b['model']}, {b['lead']}.",
        "",
        f"Shipped calibration: observed = {b['calibration']['a']} + {b['calibration']['b']} × forecast, "
        f"σ = {b['calibration']['sigma']} °C. Raw forecast bias {b['temperature']['rawBias']:+} °C; "
        f"mean absolute error {b['temperature']['rawMae']} → {b['temperature']['calibratedMae']} °C "
        "(out of sample).",
        "",
        f"| At C/L = {b['costRatio']} | Paala | Forecast min < {b['threshold']} °C |",
        "|---|---|---|",
        f"| Frost nights caught (hit rate) | {pct(p['hitRate'])} | {pct(base['hitRate'])} |",
        f"| Alerts that were false alarms | {pct(p['falseAlarmRatio'])} | {pct(base['falseAlarmRatio'])} |",
        f"| Alerts sent | {p['hits'] + p['falseAlarms']} | {base['hits'] + base['falseAlarms']} |",
        f"| Brier score (lower is better) | {p['brier']} | {base['brier']} |",
        f"| Economic value (1 = perfect) | {p['value']} | {base['value']} |",
        "",
        f"Brier skill vs climatology: {b['brierSkillVsClimatology']}.",
        "",
        f"## By danger temperature (C/L = {b['costRatio']})",
        "",
        "| θ | Frost nights | Paala hit / false-alarm / value | Rule hit / false-alarm / value |",
        "|---|---|---|---|",
        *[f"| {r['threshold']} °C | {r['frostNights']} | {pct(r['paala']['hitRate'])} / "
          f"{pct(r['paala']['falseAlarmRatio'])} / {r['paala']['value']} | {pct(r['baseline']['hitRate'])} / "
          f"{pct(r['baseline']['falseAlarmRatio'])} / {r['baseline']['value']} |" for r in b["byThreshold"]],
        "",
    ])


if __name__ == "__main__":
    main()
