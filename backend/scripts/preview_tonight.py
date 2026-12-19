"""Run the real decision for the demo fields on this machine: no AWS, nothing sent.

    python scripts/preview_tonight.py                     # tonight, live 51-member ECMWF ensemble
    python scripts/preview_tonight.py --replay 2024-12-15 # a past night, from the forecast issued the day before

Scores every demo field with the same code the Lambda runs (crop stage, calibrated P(frost),
cost-loss rule) and writes dashboard/data/decisions.preview.json (tonight) or
decisions.replay.json (replay), which the dashboard shows when it has no API.

A replay uses ECMWF IFS's day-ahead run from Open-Meteo Previous Runs: one deterministic
forecast instead of 51 members, so its probability comes from the calibration's sigma alone.
"""

import argparse
import json
import os
import sys
import urllib.parse
import urllib.request
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
os.environ.setdefault("AWS_DEFAULT_REGION", "ap-south-1")  # app.py builds boto3 clients at import
sys.path.insert(0, str(HERE.parent / "src" / "notify"))
sys.path.insert(0, str(HERE))

import app  # noqa: E402
import forecast  # noqa: E402
from seed_demo import demo_fields  # noqa: E402

IST = timezone(timedelta(hours=5, minutes=30))
DATA = HERE.parent.parent / "dashboard" / "data"
PREVIOUS_RUNS_URL = "https://previous-runs-api.open-meteo.com/v1/forecast"


def replay_minimum(cell: str, night: date) -> list[float]:
    """Night minimum (18:00-08:00 IST) from the ECMWF IFS run issued the day before."""
    lat, lon = forecast.cell_center(cell)
    query = urllib.parse.urlencode({
        "latitude": lat, "longitude": lon, "hourly": "temperature_2m_previous_day1",
        "models": "ecmwf_ifs025", "timezone": "Asia/Kolkata",
        "start_date": night.isoformat(), "end_date": (night + timedelta(days=1)).isoformat(),
    })
    with urllib.request.urlopen(f"{PREVIOUS_RUNS_URL}?{query}", timeout=30) as resp:
        hourly = json.load(resp)["hourly"]
    start = f"{night}T{forecast.NIGHT_START_HOUR:02d}:00"
    end = f"{night + timedelta(days=1)}T{forecast.NIGHT_END_HOUR:02d}:00"
    values = [v for t, v in zip(hourly["time"], hourly["temperature_2m_previous_day1"])
              if start <= t <= end and v is not None]
    if not values:
        raise ValueError(f"no archived forecast for {cell} on {night}")
    return [min(values)]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--night", default=datetime.now(IST).date().isoformat())
    ap.add_argument("--replay", help="a past night (YYYY-MM-DD) to replay from its archived forecast")
    ap.add_argument("--fields", type=int, default=40)
    args = ap.parse_args()
    night = date.fromisoformat(args.replay or args.night)
    out = DATA / ("decisions.replay.json" if args.replay else "decisions.preview.json")

    fields = [f | {"farmerId": farmer["farmerId"]} for farmer in demo_fields(args.fields, night)
              for f in farmer["fields"]]
    by_cell = defaultdict(list)
    for f in fields:
        by_cell[forecast.cell_id(f["lat"], f["lon"])].append(f)

    rows = []
    for cell, cell_fields in sorted(by_cell.items()):
        mins = (replay_minimum(cell, night) if args.replay
                else forecast.night_minimums(forecast.fetch_ensemble(*forecast.cell_center(cell)), night))
        for f in cell_fields:
            s = app.score_field(f, mins, night)
            rows.append({
                "fieldId": f["fieldId"], "nightDate": night.isoformat(), "cellId": cell,
                **{k: (round(v, 3) if isinstance(v, float) else v) for k, v in s.items()},
                "decidedAt": datetime.now(IST).isoformat(timespec="seconds"),
                "sentAt": None, "delivery": None, "reply": None, "morningFrost": None, "voice": False,
                "lat": round(f["lat"], 2), "lon": round(f["lon"], 2), "village": f["village"],
                "canIrrigate": f["canIrrigate"],
            })
        print(f"{cell}: {len(cell_fields)} fields, tonight's min {sum(mins) / len(mins):.1f} °C "
              f"({min(mins):.1f} to {max(mins):.1f} across {len(mins)} members)")

    rows.sort(key=lambda r: -r["pFrost"])
    out.write_text(json.dumps(rows, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    alerts = sum(r["action"] == "ALERT" for r in rows)
    print(f"night {night}: {len(rows)} fields, {alerts} would be alerted -> {out}")


if __name__ == "__main__":
    main()
