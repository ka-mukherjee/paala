import random
import sys
from datetime import date, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

import pytest  # noqa: E402

import backtest as bt  # noqa: E402
import robustness as rb  # noqa: E402


def make_pairs(start: date, days: int, offset: float = 0.0, station: str = "A") -> list[dict]:
    """Forecasts cycling 2..9 deg C; observed = forecast + offset, with a small alternating error."""
    return [{"station": station, "date": start + timedelta(days=d), "forecast": 2.0 + d % 8,
             "observed": 2.0 + d % 8 + offset + (0.4 if d % 2 else -0.4)} for d in range(days)]


TWO_SEASONS = make_pairs(date(2024, 2, 1), 28) + make_pairs(date(2024, 12, 1), 70, offset=3.0)


# ---------- season split ----------
def test_season_split_fits_on_one_season_and_scores_the_other():
    rows = rb.season_split(TWO_SEASONS)
    assert [(r["fitOn"], r["scoredOn"]) for r in rows] == [("2023-24", "2024-25"), ("2024-25", "2023-24")]
    assert [(r["fitPairs"], r["pairs"]) for r in rows] == [(28, 70), (70, 28)]
    first = make_pairs(date(2024, 2, 1), 28)
    assert rows[0]["calibration"] == bt.fit_linear([p["forecast"] for p in first], [p["observed"] for p in first])


def test_season_split_calibration_ignores_the_scored_season():
    changed = [{**p, "observed": p["observed"] - 50} if p["date"] >= date(2024, 12, 1) else p for p in TWO_SEASONS]
    before, after = rb.season_split(TWO_SEASONS)[0], rb.season_split(changed)[0]
    assert before["calibration"] == after["calibration"]
    assert after["coldNights"] == after["pairs"] == 70


# ---------- week bootstrap ----------
def test_bootstrap_is_deterministic_with_the_seed():
    probs, _ = bt.leave_one_week_out(TWO_SEASONS, bt.THRESHOLD)
    one = rb.week_bootstrap(TWO_SEASONS, probs, resamples=100, seed=1)
    assert one == rb.week_bootstrap(TWO_SEASONS, probs, resamples=100, seed=1)
    assert one != rb.week_bootstrap(TWO_SEASONS, probs, resamples=100, seed=2)


def test_bootstrap_resamples_whole_weeks():
    # Week 0: two stations, always cold, Paala catches all. Week 1: one station, always mild.
    pairs = [{"station": s, "date": date(2024, 12, 1 + d), "forecast": 4.5, "observed": 1.0}
             for s in "AB" for d in range(7)]
    pairs += [{"station": "A", "date": date(2024, 12, 8 + d), "forecast": 12.0, "observed": 12.0} for d in range(7)]
    totals = rb.week_totals(pairs, [1.0] * 14 + [0.0] * 7)
    assert list(totals) == [(2024, 0), (2024, 1)]
    rng, seen = random.Random(0), set()
    for _ in range(50):
        t = rb.add_up([totals[w] for w in rb.draw_weeks(list(totals), rng)])
        seen.add((t["paala"]["hits"], t["paala"]["quiet"]))
    # Only whole weeks can appear: two cold, one of each, or two mild. Never part of a week.
    assert seen == {(28, 0), (14, 7), (0, 14)}


def test_unresampled_totals_match_the_backtest():
    probs, _ = bt.leave_one_week_out(TWO_SEASONS, bt.THRESHOLD)
    events = rb.events_of(TWO_SEASONS)
    d = bt.decide_all(TWO_SEASONS, probs, events, bt.COST_RATIO)
    point = rb.lead(rb.add_up(list(rb.week_totals(TWO_SEASONS, probs).values())))
    base = sum(events) / len(events)
    assert point["value"] == pytest.approx(d["paala"]["value"] - d["baseline"]["value"])
    assert point["hitRate"] == pytest.approx(d["paala"]["hitRate"] - d["baseline"]["hitRate"])
    assert point["brierSkill"] == pytest.approx(1 - d["paala"]["brier"] / (base * (1 - base)))


def test_percentile_interpolates():
    assert rb.percentile([3.0, 1.0, 2.0], 50) == 2.0
    assert rb.percentile([0.0, 10.0], 5) == pytest.approx(0.5)


# ---------- per station ----------
def test_per_station_counts_false_alarms_where_no_night_was_cold():
    day = date(2024, 12, 1)
    pairs = [{"station": "A", "date": day, "forecast": 4.5, "observed": 1.0},   # Paala hits, rule misses
             {"station": "A", "date": day + timedelta(1), "forecast": 9.0, "observed": 9.0},
             {"station": "B", "date": day, "forecast": 4.5, "observed": 8.0},   # Paala false alarm
             {"station": "C", "date": day, "forecast": 9.0, "observed": 9.0}]   # both silent
    stations = [{"id": s, "name": s} for s in "ABC"]
    r = rb.per_station(stations, pairs, [0.9, 0.0, 0.9, 0.0])
    assert [s["verdict"] for s in r["stations"]] == ["beats", "trails", "ties"]
    assert r["count"] == {"beats": 1, "ties": 1, "trails": 1}
    assert r["stations"][1]["paala"]["value"] is None
    assert r["saved"] == pytest.approx(0.7 - 0.3)
    assert r["top"][0]["name"] == "A"
