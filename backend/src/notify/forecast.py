"""Open-Meteo ensemble client: tonight's minimum temperature per ensemble member."""

import json
import urllib.parse
import urllib.request
from datetime import date, timedelta

ENSEMBLE_URL = "https://ensemble-api.open-meteo.com/v1/ensemble"
GRID = 0.25  # ECMWF IFS 0.25° cell
NIGHT_START_HOUR = 18  # 6 PM IST tonight ...
NIGHT_END_HOUR = 8  # ... to 8 AM IST tomorrow


def cell_id(lat: float, lon: float) -> str:
    """Snap a field to its model grid cell so each cell is fetched once, not once per farmer."""
    snap = lambda v: round(round(v / GRID) * GRID, 2)
    return f"{snap(lat):.2f}_{snap(lon):.2f}"


def cell_center(cell: str) -> tuple[float, float]:
    lat, lon = cell.split("_")
    return float(lat), float(lon)


def fetch_ensemble(lat: float, lon: float, model: str = "ecmwf_ifs025", timeout: int = 20) -> dict:
    query = urllib.parse.urlencode({
        "latitude": lat,
        "longitude": lon,
        "hourly": "temperature_2m",
        "models": model,
        "timezone": "Asia/Kolkata",
        "forecast_days": 3,
    })
    with urllib.request.urlopen(f"{ENSEMBLE_URL}?{query}", timeout=timeout) as resp:
        return json.load(resp)


def night_minimums(payload: dict, night: date) -> list[float]:
    """Minimum 2 m temperature over tonight's window (18:00 night -> 08:00 next day), one value per member."""
    hourly = payload["hourly"]
    start = f"{night.isoformat()}T{NIGHT_START_HOUR:02d}:00"
    end = f"{(night + timedelta(days=1)).isoformat()}T{NIGHT_END_HOUR:02d}:00"
    idx = [i for i, t in enumerate(hourly["time"]) if start <= t <= end]
    if not idx:
        raise ValueError(f"forecast does not cover night {night}")

    member_keys = [k for k in hourly if k.startswith("temperature_2m")]
    mins = []
    for key in member_keys:
        values = [hourly[key][i] for i in idx if hourly[key][i] is not None]
        if values:
            mins.append(min(values))
    return mins
