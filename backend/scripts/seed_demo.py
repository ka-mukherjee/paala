"""Load demo farmers and fields into DynamoDB.

Usage:  python scripts/seed_demo.py --stack paala-dev [--file seed/farmers.local.json]

The seed file holds real phone numbers, so it is git-ignored; copy seed/farmers.example.json.
"""

import argparse
import json
import sys
from decimal import Decimal
from pathlib import Path

import boto3

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src" / "notify"))
from forecast import cell_id  # noqa: E402


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--stack", default="paala-dev")
    ap.add_argument("--file", default="seed/farmers.local.json")
    ap.add_argument("--region", default="ap-south-1")
    args = ap.parse_args()

    data = json.loads(Path(args.file).read_text(encoding="utf-8"), parse_float=Decimal)
    ddb = boto3.resource("dynamodb", region_name=args.region)
    farmers = ddb.Table(f"{args.stack}-farmers")
    fields = ddb.Table(f"{args.stack}-fields")

    n_fields = 0
    for farmer in data["farmers"]:
        farmers.put_item(Item={"farmerId": farmer["farmerId"], "phone": farmer["phone"],
                               "language": farmer.get("language", "hi"), "channel": "whatsapp"})
        for f in farmer["fields"]:
            fields.put_item(Item={**f, "farmerId": farmer["farmerId"],
                                  "cellId": cell_id(float(f["lat"]), float(f["lon"]))})
            n_fields += 1
    print(f"seeded {len(data['farmers'])} farmers, {n_fields} fields into {args.stack}")


if __name__ == "__main__":
    main()
