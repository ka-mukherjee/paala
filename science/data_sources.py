"""Download and cache the two public datasets the backtest needs (standard library only).

- NOAA GSOD daily station minimums, from the Registry of Open Data on AWS (s3://noaa-gsod-pds)
- Open-Meteo Previous Runs: what ECMWF IFS forecast one day ahead, hour by hour

Files are cached in science/data/raw/ (git-ignored), so a second run needs no network.
"""

import csv
import io
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict
from datetime import date, datetime
from pathlib import Path

RAW = Path(__file__).resolve().parent / "data" / "raw"
ISD_HISTORY_URL = "https://www.ncei.noaa.gov/pub/data/noaa/isd-history.csv"
GSOD_URL = "https://noaa-gsod-pds.s3.amazonaws.com/{year}/{station}.csv"
PREVIOUS_RUNS_URL = "https://previous-runs-api.open-meteo.com/v1/forecast"
MODEL = "ecmwf_ifs025"
# Rajasthan, Punjab, Haryana, Delhi and west Uttar Pradesh: the rabi frost belt Paala serves.
BOX = {"lat": (24.0, 32.5), "lon": (72.0, 80.0)}
MAX_ELEVATION_M = 400  # the farm plains; Himalayan hill stations are a different climate
MISSING_F = 9999.9


def _fetch(path: Path, url: str, timeout: int = 90) -> bytes | None:
    """Cached GET. Returns None for 404 (a station without a file that year)."""
    if path.exists():
        return path.read_bytes()
    req = urllib.request.Request(url, headers={"User-Agent": "paala-frost-backtest"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = resp.read()
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(body)
    time.sleep(0.3)  # be polite to free services
    return body


def candidate_stations(active_since: str = "20231201", active_until: str = "20250801") -> list[dict]:
    """Indian stations in the frost belt, reporting since before the training winter.

    isd-history's END column lags by months, so it only screens out closed stations;
    whether a station covers the test winter is decided by its GSOD files.
    """
    body = _fetch(RAW / "isd-history.csv", ISD_HISTORY_URL)
    stations = []
    for row in csv.DictReader(io.StringIO(body.decode("utf-8", errors="replace"))):
        try:
            lat, lon = float(row["LAT"]), float(row["LON"])
        except ValueError:
            continue
        try:
            elev = float(row["ELEV(M)"])
        except ValueError:
            continue
        if (row["CTRY"] == "IN" and BOX["lat"][0] <= lat <= BOX["lat"][1]
                and BOX["lon"][0] <= lon <= BOX["lon"][1] and elev <= MAX_ELEVATION_M
                and row["BEGIN"] <= active_since and row["END"] >= active_until):
            stations.append({"id": row["USAF"] + row["WBAN"], "name": row["STATION NAME"].title(),
                             "lat": lat, "lon": lon, "elev": elev})
    return stations


def gsod_minimums(station: str, years: list[int]) -> dict[date, float]:
    """Observed daily minimum (deg C) per UTC day. GSOD reports deg F, 9999.9 when missing."""
    out = {}
    for year in years:
        body = _fetch(RAW / "gsod" / str(year) / f"{station}.csv",
                      GSOD_URL.format(year=year, station=station))
        if body is None:
            continue
        for row in csv.DictReader(io.StringIO(body.decode("utf-8", errors="replace"))):
            value = float(row["MIN"])
            if value < MISSING_F:
                out[date.fromisoformat(row["DATE"])] = round((value - 32) * 5 / 9, 2)
    return out


def forecast_minimums(station: str, lat: float, lon: float, start: date, end: date) -> dict[date, float]:
    """Day-ahead forecast minimum per UTC day, from the hourly 'previous_day1' series.

    The same UTC-day window as GSOD, so forecast and observation describe the same 24 hours.
    """
    query = urllib.parse.urlencode({
        "latitude": lat, "longitude": lon, "hourly": "temperature_2m_previous_day1",
        "models": MODEL, "timezone": "GMT",
        "start_date": start.isoformat(), "end_date": end.isoformat(),
    })
    body = _fetch(RAW / "previous_runs" / f"{station}_{start}_{end}.json", f"{PREVIOUS_RUNS_URL}?{query}")
    hourly = json.loads(body)["hourly"]
    by_day = defaultdict(list)
    for t, v in zip(hourly["time"], hourly["temperature_2m_previous_day1"]):
        if v is not None:
            by_day[datetime.fromisoformat(t).date()].append(v)
    return {d: min(vs) for d, vs in by_day.items() if len(vs) >= 20}  # skip days with gaps
