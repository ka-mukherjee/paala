"""Crop stage -> danger temperature -> calibrated frost probability.

One model, two users: the notify Lambda calls it every night, and science/backtest.py
scores the very same functions against NOAA station minimums.

    P(frost) = Phi((theta_stage - (a + b * Tmin_hat)) / sigma)

Tmin_hat is tonight's forecast minimum, a + b * Tmin_hat corrects the model's local bias,
sigma is how wrong the corrected forecast usually is. a, b, sigma come from calibration.json,
which science/backtest.py fits and writes next to this file.
"""

import json
import math
from datetime import date
from pathlib import Path

# Danger temperature at screen height (2 m), per crop stage, by days after sowing (DAS).
# On a clear, calm night the canopy runs 2-4 deg C colder than the 2 m sensor, so a screen
# minimum of +2 deg C already means frost on the leaves. Agronomic rules of thumb for
# north-west India rabi crops; the 7:30 AM farmer reports are there to tune them.
# Each entry: (first DAS of the stage, stage name, danger temperature deg C)
STAGES: dict[str, list[tuple[int, str, float]]] = {
    "mustard": [(0, "vegetative", 0.0), (35, "flowering", 3.0), (75, "pod filling", 2.0),
                (110, "maturity", -1.0)],
    "potato": [(0, "emergence", 2.0), (25, "tuber bulking", 3.0), (85, "maturity", 2.0)],
    "gram": [(0, "vegetative", 0.0), (50, "flowering", 3.0), (90, "podding", 2.0),
             (120, "maturity", -1.0)],
    "wheat": [(0, "tillering", -2.0), (45, "jointing", 0.0), (75, "heading", 2.0),
              (100, "grain filling", 1.0), (130, "maturity", -2.0)],
}
DEFAULT_THRESHOLD = 2.0
CROPS_HI = {"mustard": "सरसों", "potato": "आलू", "gram": "चना", "wheat": "गेहूं"}

DEFAULT_CALIBRATION = {"a": 0.0, "b": 1.0, "sigma": 2.0}  # used only until backtest.py has run
_CALIBRATION_FILE = Path(__file__).resolve().parent / "calibration.json"


def crop_stage(crop: str, sowing: date | None, night: date) -> tuple[str, float, int | None]:
    """(stage name, danger temperature, days after sowing) for a crop on a given night."""
    stages = STAGES.get(crop)
    if not stages or sowing is None:
        return "unknown", DEFAULT_THRESHOLD, None
    das = (night - sowing).days
    stage, threshold = stages[0][1], stages[0][2]
    for first_das, name, theta in stages:
        if das >= first_das:
            stage, threshold = name, theta
    return stage, threshold, das


def load_calibration(path: Path = _CALIBRATION_FILE) -> dict:
    try:
        cal = json.loads(path.read_text(encoding="utf-8"))
        return {k: float(cal[k]) for k in ("a", "b", "sigma")}
    except (OSError, KeyError, ValueError):
        return dict(DEFAULT_CALIBRATION)


def _phi(z: float) -> float:
    return 0.5 * (1.0 + math.erf(z / math.sqrt(2.0)))


def frost_probability(tmin_hat: float, threshold: float, cal: dict, spread: float = 0.0) -> float:
    """Calibrated chance that the night minimum falls to the danger temperature or below.

    spread (the ensemble's standard deviation tonight) can only widen the distribution:
    on nights the members disagree, the model is never more confident than the ensemble.
    """
    expected = cal["a"] + cal["b"] * tmin_hat
    sigma = max(cal["sigma"], spread)
    return _phi((threshold - expected) / sigma)
