"""Load demo farmers and fields into DynamoDB.

Usage:
  python scripts/seed_demo.py --stack paala-dev [--file seed/farmers.local.json] [--demo-fields 40]

--file         real demo farmers (with phone numbers) who receive WhatsApp messages. The seed file
               holds real numbers, so it is git-ignored; copy seed/farmers.example.json.
--demo-fields  map-only fields around Sri Ganganagar and Hanumangarh. They are scored every night
               and appear on the dashboard, but have no phone and are never messaged.
"""

import argparse
import json
import random
import sys
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

import boto3

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src" / "notify"))
from forecast import cell_id  # noqa: E402

# Rabi villages and towns of the Ganganagar-Hanumangarh canal belt (approximate centres).
VILLAGES = [
    ("Padampur", 29.71, 73.62), ("Raisinghnagar", 29.53, 73.45), ("Suratgarh", 29.32, 73.90),
    ("Hanumangarh", 29.58, 74.32), ("Pilibanga", 29.49, 74.08), ("Sadulshahar", 29.92, 74.18),
    ("Karanpur", 30.07, 73.53), ("Anupgarh", 29.19, 73.21), ("Rawatsar", 29.28, 74.38),
    ("Nohar", 29.18, 74.77), ("Sangaria", 29.80, 74.47), ("Gharsana", 29.25, 73.11),
]
CROPS = [("mustard", 0.55), ("gram", 0.2), ("wheat", 0.15), ("potato", 0.1)]


def demo_fields(n: int, today: date, seed: int = 7) -> list[dict]:
    """n synthetic farmers, one field each, spread over the villages with realistic sowing dates."""
    rng = random.Random(seed)  # same layout every time, so the demo map is stable
    farmers = []
    for i in range(n):
        village, lat, lon = VILLAGES[i % len(VILLAGES)]
        crop = rng.choices([c for c, _ in CROPS], weights=[w for _, w in CROPS])[0]
        sown = today - timedelta(days=rng.randint(25, 95))  # mid-October to late November
        can_irrigate = rng.random() < 0.85
        farmers.append({
            "farmerId": f"demo-{i + 1:02d}", "channel": "none",
            "fields": [{
                "fieldId": f"d_{i + 1:04d}", "village": village,
                "lat": round(lat + rng.uniform(-0.08, 0.08), 4), "lon": round(lon + rng.uniform(-0.08, 0.08), 4),
                "crop": crop, "sowingDate": sown.isoformat(), "canIrrigate": can_irrigate,
                "costRatio": 0.3 if can_irrigate else 0.5,
            }],
        })
    return farmers


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--stack", default="paala-dev")
    ap.add_argument("--file", help="real demo farmers with phone numbers (git-ignored)")
    ap.add_argument("--demo-fields", type=int, default=0)
    ap.add_argument("--region", default="ap-south-1")
    args = ap.parse_args()

    farmers_in = []
    if args.file:
        farmers_in += json.loads(Path(args.file).read_text(encoding="utf-8"))["farmers"]
    farmers_in += demo_fields(args.demo_fields, date.today())
    if not farmers_in:
        sys.exit("nothing to seed: pass --file and/or --demo-fields")

    ddb = boto3.resource("dynamodb", region_name=args.region)
    farmers = ddb.Table(f"{args.stack}-farmers")
    fields = ddb.Table(f"{args.stack}-fields")

    n_fields = 0
    for farmer in json.loads(json.dumps(farmers_in), parse_float=Decimal):
        item = {"farmerId": farmer["farmerId"], "language": farmer.get("language", "hi"),
                "channel": farmer.get("channel", "whatsapp"), "onboarding": "done"}
        if farmer.get("phone"):
            item["phone"] = farmer["phone"]
        farmers.put_item(Item=item)
        for f in farmer["fields"]:
            fields.put_item(Item={**f, "farmerId": farmer["farmerId"],
                                  "cellId": cell_id(float(f["lat"]), float(f["lon"]))})
            n_fields += 1
    print(f"seeded {len(farmers_in)} farmers, {n_fields} fields into {args.stack}")


if __name__ == "__main__":
    main()
