"""Read-only API for the officer dashboard.

    GET /decisions?night=YYYY-MM-DD   one night's decisions joined with field locations (default: today, IST)
    GET /summary?days=14              per-night counts: alerts, deliveries, replies, frost reports

Privacy: no phone numbers or farmer ids leave the backend, and coordinates are rounded to
two decimals (about 1 km), enough for a district map and not enough to find a house.
"""

import json
import os
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import boto3
from boto3.dynamodb.conditions import Attr, Key

IST = timezone(timedelta(hours=5, minutes=30))
MAX_DAYS = 60
PUBLIC_DECISION_FIELDS = (
    "fieldId", "nightDate", "cellId", "crop", "stage", "daysAfterSowing", "threshold",
    "tminForecast", "tminSpread", "pFrost", "pEnsemble", "membersBelow", "membersTotal", "costRatio",
    "action", "firstAction", "decidedAt", "sentAt", "delivery", "reply", "morningFrost",
    "recheckPFrost", "recheckAt", "voiceMessageId", "voiceError",
)

_ddb = boto3.resource("dynamodb")


def _plain(v):
    """DynamoDB Decimals -> int/float for JSON."""
    if isinstance(v, Decimal):
        return int(v) if v == v.to_integral_value() else float(v)
    if isinstance(v, dict):
        return {k: _plain(x) for k, x in v.items()}
    if isinstance(v, list):
        return [_plain(x) for x in v]
    return v


def _all(op, **kwargs) -> list[dict]:
    items = []
    while True:
        page = op(**kwargs)
        items += page["Items"]
        if "LastEvaluatedKey" not in page:
            return items
        kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]


def public_view(decision: dict, field: dict) -> dict:
    """One dashboard row: the decision's public attributes plus a rounded field location."""
    row = {k: _plain(decision[k]) for k in PUBLIC_DECISION_FIELDS if k in decision}
    row["voice"] = "voiceMessageId" in decision
    row.pop("voiceMessageId", None)
    for k in ("delivery", "reply", "morningFrost", "sentAt"):
        row.setdefault(k, None)
    lat, lon = field.get("lat"), field.get("lon")
    row.update({
        "lat": round(float(lat), 2) if lat is not None else None,
        "lon": round(float(lon), 2) if lon is not None else None,
        "village": field.get("village") or f"Cell {decision.get('cellId', '')}",
        "canIrrigate": bool(field.get("canIrrigate", True)),
    })
    return row


def summarise(decisions: list[dict]) -> list[dict]:
    """Per-night counts, newest first."""
    nights = defaultdict(lambda: {"fields": 0, "alerts": 0, "allClear": 0, "sent": 0, "delivered": 0,
                                  "irrigated": 0, "couldNot": 0, "frostSeen": 0, "noFrost": 0})
    for d in decisions:
        n = nights[d["nightDate"]]
        n["fields"] += 1
        n["alerts"] += d.get("action") in ("ALERT", "UPDATE") or d.get("firstAction") == "ALERT"
        n["allClear"] += d.get("action") == "ALL_CLEAR"
        n["sent"] += d.get("sentAt") is not None
        n["delivered"] += d.get("delivery") in ("delivered", "read")
        n["irrigated"] += d.get("reply") == "1"
        n["couldNot"] += d.get("reply") == "2"
        n["frostSeen"] += d.get("morningFrost") is True
        n["noFrost"] += d.get("morningFrost") is False
    return [{"nightDate": k, **v} for k, v in sorted(nights.items(), reverse=True)]


def _response(status: int, body) -> dict:
    return {"statusCode": status, "headers": {"content-type": "application/json",
                                               "cache-control": "max-age=60"},
            "body": json.dumps(body, ensure_ascii=False)}


def handler(event, context):
    path = event.get("rawPath", "")
    q = event.get("queryStringParameters") or {}

    if path.endswith("/decisions"):
        night = q.get("night") or datetime.now(IST).date().isoformat()
        try:
            datetime.strptime(night, "%Y-%m-%d")
        except ValueError:
            return _response(400, {"error": "night must be YYYY-MM-DD"})
        decisions = _ddb.Table(os.environ["DECISIONS_TABLE"])
        items = _all(decisions.query, IndexName="byNight", KeyConditionExpression=Key("nightDate").eq(night))
        fields = {f["fieldId"]: f for f in _all(_ddb.Table(os.environ["FIELDS_TABLE"]).scan)}
        rows = [public_view(d, fields.get(d["fieldId"], {})) for d in items]
        return _response(200, sorted(rows, key=lambda r: -r.get("pFrost", 0)))

    if path.endswith("/summary"):
        try:
            days = max(1, min(MAX_DAYS, int(q.get("days", 14))))
        except ValueError:
            return _response(400, {"error": "days must be a number"})
        since = (datetime.now(IST).date() - timedelta(days=days)).isoformat()
        decisions = _ddb.Table(os.environ["DECISIONS_TABLE"])
        items = _all(decisions.scan, FilterExpression=Attr("nightDate").gte(since))
        return _response(200, summarise([_plain(d) for d in items]))

    return _response(404, {"error": "not found"})
