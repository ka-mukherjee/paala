import sys
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE.parent.parent / "backend" / "src" / "notify"))

import pytest  # noqa: E402

import backtest as bt  # noqa: E402
import frost_model  # noqa: E402


def test_fit_linear_recovers_a_known_line():
    xs = [float(x) for x in range(20)]
    ys = [1.5 + 0.8 * x + (0.5 if i % 2 else -0.5) for i, x in enumerate(xs)]
    fit = bt.fit_linear(xs, ys)
    assert fit["a"] == pytest.approx(1.5, abs=0.1) and fit["b"] == pytest.approx(0.8, abs=0.01)
    assert fit["sigma"] == pytest.approx(0.5, abs=0.05)


def test_contingency_and_scores():
    table = bt.contingency([True, True, False, False], [True, False, True, False])
    assert table == {"hits": 1, "misses": 1, "falseAlarms": 1, "quiet": 1}
    assert bt.scores(table) == {"hitRate": 0.5, "falseAlarmRatio": 0.5}


def test_value_score_is_one_for_perfect_and_zero_for_never_protecting():
    perfect = {"hits": 10, "misses": 0, "falseAlarms": 0, "quiet": 90}
    never = {"hits": 0, "misses": 10, "falseAlarms": 0, "quiet": 90}
    assert bt.value_score(perfect, 0.3) == pytest.approx(1.0)
    assert bt.value_score(never, 0.3) == pytest.approx(0.0)


def test_reliability_bins_group_by_forecast_probability():
    rows = bt.reliability([0.05, 0.05, 0.95, 1.0], [False, True, True, True])
    assert rows[0] == {"bin": [0.0, 0.1], "n": 2, "forecast": 0.05, "observed": 0.5}
    assert rows[-1]["n"] == 2 and rows[-1]["observed"] == 1.0


def test_week_of_splits_seasons_and_weeks():
    assert bt.week_of(date(2024, 12, 1)) == (2024, 0)
    assert bt.week_of(date(2025, 1, 1)) == (2024, 4)
    assert bt.week_of(date(2024, 2, 29)) == (2023, 12)


def test_leave_one_week_out_never_uses_the_held_out_week():
    # Week 0 is wildly different; if it leaked into its own fit, its probability would jump.
    pairs = [{"date": date(2024, 12, 1 + d), "forecast": 8.0 + d % 5, "observed": 8.0 + d % 5 + (d % 3 - 1) * 0.3}
             for d in range(7, 28)]
    pairs += [{"date": date(2024, 12, 1 + d), "forecast": 10.0, "observed": -20.0} for d in range(7)]
    probs, fits = bt.leave_one_week_out(pairs, threshold=4.0)
    assert all(p < 0.01 for p in probs[-7:])  # week 0 was judged by a fit that never saw it
    assert fits[(2024, 0)]["a"] + fits[(2024, 0)]["b"] * 10 > 9


# ---------- the shared model ----------
def test_crop_stage_follows_days_after_sowing():
    sown = date(2026, 10, 20)
    assert frost_model.crop_stage("mustard", sown, date(2026, 11, 10))[:2] == ("vegetative", 0.0)
    assert frost_model.crop_stage("mustard", sown, date(2026, 12, 19))[:2] == ("flowering", 3.0)
    assert frost_model.crop_stage("mustard", sown, date(2027, 1, 20))[:2] == ("pod filling", 2.0)
    assert frost_model.crop_stage("okra", sown, date(2026, 12, 19))[:2] == ("unknown", 2.0)


def test_frost_probability_moves_the_right_way():
    cal = {"a": 0.0, "b": 1.0, "sigma": 1.5}
    assert frost_model.frost_probability(2.0, 2.0, cal) == pytest.approx(0.5)
    assert frost_model.frost_probability(0.0, 2.0, cal) > 0.9
    assert frost_model.frost_probability(8.0, 2.0, cal) < 0.001
    # A wide ensemble spread can only lower confidence, never raise it.
    assert frost_model.frost_probability(8.0, 2.0, cal, spread=4.0) > frost_model.frost_probability(8.0, 2.0, cal)


def test_shipped_calibration_loads():
    cal = frost_model.load_calibration()
    assert set(cal) == {"a", "b", "sigma"} and cal["sigma"] > 0
