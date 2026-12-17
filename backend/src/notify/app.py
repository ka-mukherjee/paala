"""Tonight's run (day-1 version): one Lambda loops over fields grouped by grid cell.

Fetch each cell once -> score each field -> decide (cost-loss rule) -> claim (field, night) -> send.
On day 2 this splits into Step Functions states; the functions below stay the same.

Invoke event (all optional):
  {"nightDate": "2026-12-17", "sendQuiet": true, "dryRun": false}
  sendQuiet: also message on QUIET nights (Gate-1 test, since real frost may not be forecast)
  dryRun:    decide and return results, write and send nothing
"""

import os
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import boto3
from botocore.exceptions import ClientError

import forecast
import whatsapp

IST = timezone(timedelta(hours=5, minutes=30))

# Screen-height (2 m) danger temperatures. Placeholder until the stage model in science/ lands.
STAGE_THRESHOLD_C = {"mustard": 2.0, "potato": 2.0, "gram": 2.0}
DEFAULT_COST_RATIO = 0.3  # C / L: protection cost over expected loss

_ddb = boto3.resource("dynamodb")


def frost_probability(member_mins: list[float], threshold: float) -> tuple[float, int]:
    """Uncalibrated v0: share of ensemble members whose night minimum falls below the threshold."""
    below = sum(1 for t in member_mins if t < threshold)
    return below / len(member_mins), below


def decide(p_frost: float, cost_ratio: float) -> str:
    """Cost-loss rule: protecting is worth it when P(frost) >= C / L."""
    return "ALERT" if p_frost >= cost_ratio else "QUIET"


def message_text(action: str, p_frost: float, tmin: float) -> str:
    pct = int(round(p_frost * 100))
    if action == "ALERT":
        return (f"आज रात आपके खेत में पाला पड़ने की {pct}% संभावना है। "
                "शाम 7 बजे से पहले हल्की सिंचाई करें। "
                "जवाब दें: 1 = कर दी, 2 = नहीं कर सकता।")
    return (f"पाला (परीक्षण): आज रात आपके खेत का अनुमानित न्यूनतम तापमान {tmin:.1f}°C है। "
            f"पाले की संभावना {pct}% है, आज सिंचाई की ज़रूरत नहीं।")


def claim_send(table, item: dict) -> bool:
    """Write the decision for (fieldId, nightDate) only if none exists yet.

    Returns True if this call won the claim (caller may send), False if a decision
    for this field-night already exists (an earlier run or a retry got there first).
    """
    try:
        table.put_item(Item=item, ConditionExpression="attribute_not_exists(fieldId)")
    except ClientError as error:
        if error.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return False
        raise
    return True


def _scan(table) -> list[dict]:
    items, kwargs = [], {}
    while True:
        page = table.scan(**kwargs)
        items += page["Items"]
        if "LastEvaluatedKey" not in page:
            return items
        kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]


def handler(event, context):
    event = event or {}
    night = (datetime.fromisoformat(event["nightDate"]).date() if event.get("nightDate")
             else datetime.now(IST).date())
    send_quiet = bool(event.get("sendQuiet"))
    dry_run = bool(event.get("dryRun"))

    farmers = {f["farmerId"]: f for f in _scan(_ddb.Table(os.environ["FARMERS_TABLE"]))}
    decisions = _ddb.Table(os.environ["DECISIONS_TABLE"])

    by_cell = defaultdict(list)
    for field in _scan(_ddb.Table(os.environ["FIELDS_TABLE"])):
        by_cell[field["cellId"]].append(field)

    results = []
    for cell, fields in by_cell.items():
        try:
            mins = forecast.night_minimums(forecast.fetch_ensemble(*forecast.cell_center(cell)), night)
        except Exception as e:  # one bad cell must not stop the others
            print(f"cell {cell} forecast failed: {e}")
            results += [{"fieldId": f["fieldId"], "action": "ERROR", "error": str(e)} for f in fields]
            continue
        tmin_mean = sum(mins) / len(mins)

        for field in fields:
            threshold = STAGE_THRESHOLD_C.get(field.get("crop", "mustard"), 2.0)
            cost_ratio = float(field.get("costRatio", DEFAULT_COST_RATIO))
            p, below = frost_probability(mins, threshold)
            action = decide(p, cost_ratio)
            item = {
                "fieldId": field["fieldId"], "nightDate": night.isoformat(), "cellId": cell,
                "crop": field.get("crop", "mustard"), "threshold": Decimal(str(threshold)),
                "tminForecast": Decimal(f"{tmin_mean:.2f}"), "pFrost": Decimal(f"{p:.3f}"),
                "membersBelow": below, "membersTotal": len(mins),
                "costRatio": Decimal(str(cost_ratio)), "action": action,
                "decidedAt": datetime.now(IST).isoformat(timespec="seconds"),
            }
            result = {k: (float(v) if isinstance(v, Decimal) else v) for k, v in item.items()}
            results.append(result)

            should_send = action == "ALERT" or send_quiet
            if dry_run:
                continue
            if not claim_send(decisions, item):
                result["skipped"] = "already decided for this night"
                continue
            if not should_send:
                continue

            phone = farmers.get(field["farmerId"], {}).get("phone")
            try:
                if not phone:
                    raise whatsapp.SendError(f"no phone for farmer {field['farmerId']}")
                msg_id = whatsapp.send_text(phone, message_text(action, p, tmin_mean))
                decisions.update_item(
                    Key={"fieldId": item["fieldId"], "nightDate": item["nightDate"]},
                    UpdateExpression="SET messageId = :m, sentAt = :t, delivery = :d",
                    ExpressionAttributeValues={":m": msg_id, ":d": "sent",
                                               ":t": datetime.now(IST).isoformat(timespec="seconds")},
                )
                result["messageId"] = msg_id
            except (whatsapp.SendError, ClientError) as e:
                print(f"send failed for {item['fieldId']}: {e}")
                decisions.update_item(
                    Key={"fieldId": item["fieldId"], "nightDate": item["nightDate"]},
                    UpdateExpression="SET delivery = :d, sendError = :e",
                    ExpressionAttributeValues={":d": "FAILED", ":e": str(e)[:500]},
                )
                result["error"] = str(e)

    print(f"night {night}: {len(results)} fields, "
          f"{sum(r['action'] == 'ALERT' for r in results)} alerts")
    return {"night": night.isoformat(), "results": results}
