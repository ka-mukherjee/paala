"""The nightly frost call: one Lambda loops over fields grouped by grid cell.

Fetch each cell once -> score each field (crop stage, calibrated P(frost)) -> decide (cost-loss
rule) -> claim (field, night) -> send Hindi text + voice note.

Invoke event (all optional):
  {"nightDate": "2026-12-17", "sendQuiet": true, "dryRun": false, "recheck": false, "morning": false}
  sendQuiet: also message on QUIET nights (Gate-1 test, since real frost may not be forecast)
  dryRun:    decide and return results, write and send nothing
  recheck:   the 5 PM run. Fields decided at 2:30 get at most one UPDATE or ALL_CLEAR;
             fields the 2:30 run missed get their first decision now.
  morning:   the 7:30 AM run. Asks about last night (nightDate defaults to yesterday).
"""

import os
import statistics
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

import boto3
from boto3.dynamodb.conditions import Key
from botocore.exceptions import BotoCoreError, ClientError

import forecast
import frost_model
import voice
import whatsapp

IST = timezone(timedelta(hours=5, minutes=30))

DEFAULT_COST_RATIO = 0.3  # C / L: protection cost over expected loss
UPDATE_MARGIN = 0.10  # 5 PM: a quiet field needs P >= C/L + 0.10 to be alerted after all
CLEAR_MARGIN = 0.15   # 5 PM: an alerted field needs P < C/L - 0.15 to be stood down
MORNING_ASK_P = 0.10  # 7:30 AM: also ask quiet fields this close to frost, so both outcomes get labels
CALIBRATION = frost_model.load_calibration()

_ddb = boto3.resource("dynamodb")


def ensemble_fraction(member_mins: list[float], threshold: float) -> tuple[float, int]:
    """Raw vote: share of ensemble members whose night minimum falls below the threshold.

    Shown in the dashboard's "why" panel next to the calibrated probability; not used to decide.
    """
    below = sum(1 for t in member_mins if t < threshold)
    return below / len(member_mins), below


def score_field(field: dict, member_mins: list[float], night: date) -> dict:
    """Crop stage -> danger temperature -> calibrated P(frost) -> decision, for one field tonight."""
    crop = field.get("crop", "mustard")
    sowing = date.fromisoformat(field["sowingDate"]) if field.get("sowingDate") else None
    stage, threshold, das = frost_model.crop_stage(crop, sowing, night)
    mean = sum(member_mins) / len(member_mins)
    spread = statistics.pstdev(member_mins) if len(member_mins) > 1 else 0.0
    p = frost_model.frost_probability(mean, threshold, CALIBRATION, spread)
    p_ens, below = ensemble_fraction(member_mins, threshold)
    cost_ratio = float(field.get("costRatio", DEFAULT_COST_RATIO))
    return {"crop": crop, "stage": stage, "daysAfterSowing": das, "threshold": threshold,
            "tminForecast": mean, "tminSpread": spread, "pFrost": p, "pEnsemble": p_ens,
            "membersBelow": below, "membersTotal": len(member_mins), "costRatio": cost_ratio,
            "action": decide(p, cost_ratio)}


def decide(p_frost: float, cost_ratio: float) -> str:
    """Cost-loss rule: protecting is worth it when P(frost) >= C / L."""
    return "ALERT" if p_frost >= cost_ratio else "QUIET"


def recheck_action(first_action: str, p_frost: float, cost_ratio: float) -> str | None:
    """5 PM follow-up to the 2:30 decision: "UPDATE", "ALL_CLEAR" or None (send nothing).

    first_action is what 2:30 decided ("ALERT" or "QUIET"); p_frost is the newer forecast.
    Hysteresis keeps a field hovering near C/L from flip-flopping. Cancelling is asymmetric:
    the farmer may already be irrigating and a missed frost costs the crop, so ALL_CLEAR needs
    a bigger move than UPDATE.
    """
    if first_action == "QUIET" and p_frost >= cost_ratio + UPDATE_MARGIN:
        return "UPDATE"
    if first_action == "ALERT" and p_frost < cost_ratio - CLEAR_MARGIN:
        return "ALL_CLEAR"
    return None


def message_text(action: str, p_frost: float, tmin: float) -> str:
    pct = int(round(p_frost * 100))
    if action in ("ALERT", "UPDATE"):
        lead = "अपडेट: " if action == "UPDATE" else ""
        return (lead + f"आज रात आपके खेत में पाला पड़ने की {pct}% संभावना है। "
                "शाम 7 बजे से पहले हल्की सिंचाई करें। "
                "जवाब दें: 1 = कर दी, 2 = नहीं कर सकता।")
    if action == "ALL_CLEAR":
        return f"अपडेट: आज रात पाले का खतरा अब कम है ({pct}%)। आज सिंचाई की ज़रूरत नहीं।"
    return (f"पाला (परीक्षण): आज रात आपके खेत का अनुमानित न्यूनतम तापमान {tmin:.1f}°C है। "
            f"पाले की संभावना {pct}% है, आज सिंचाई की ज़रूरत नहीं।")


def send_alert(phone: str | None, action: str, p_frost: float, tmin: float, voice_key: str) -> dict:
    """Text first (the part that must arrive), then the Polly voice note as best effort.

    Raises SendError only if the text fails. Returns the message ids, plus voiceError if the voice failed.
    """
    if not phone:
        raise whatsapp.SendError("no phone for this field's farmer")
    sent = {"messageId": whatsapp.send_text(phone, message_text(action, p_frost, tmin))}
    if action == "QUIET":  # Gate-1 test messages stay text only
        return sent
    try:
        url = voice.synthesize(voice.script(action, p_frost), voice_key)
        sent["voiceMessageId"] = whatsapp.send_audio(phone, url)
    except (whatsapp.SendError, ClientError, BotoCoreError) as e:
        print(f"voice note failed for {voice_key}: {e}")
        sent["voiceError"] = str(e)[:300]
    return sent


def _record_send(decisions, key: dict, sent: dict, prefix: str = "") -> None:
    """Store message ids on the decision. prefix "recheck" keeps the 5 PM send apart from the 2:30 one."""
    names = {k: (prefix + k[0].upper() + k[1:]) if prefix else k
             for k in ("messageId", "voiceMessageId", "voiceError", "sentAt", "delivery")}
    values = {**sent, "sentAt": datetime.now(IST).isoformat(timespec="seconds"), "delivery": "sent"}
    decisions.update_item(
        Key=key,
        UpdateExpression="SET " + ", ".join(f"#{k} = :{k}" for k in values),
        ExpressionAttributeNames={f"#{k}": names[k] for k in values},
        ExpressionAttributeValues={f":{k}": v for k, v in values.items()},
    )


def _record_failure(decisions, key: dict, error: Exception, prefix: str = "") -> None:
    delivery, send_error = (prefix + "Delivery", prefix + "SendError") if prefix else ("delivery", "sendError")
    decisions.update_item(
        Key=key,
        UpdateExpression="SET #d = :d, #e = :e",
        ExpressionAttributeNames={"#d": delivery, "#e": send_error},
        ExpressionAttributeValues={":d": "FAILED", ":e": str(error)[:500]},
    )


def recheck_field(decisions, prev: dict, item: dict, phone: str | None) -> dict:
    """Apply the 5 PM re-check to a field already decided at 2:30. Sends at most once per night."""
    key = {"fieldId": item["fieldId"], "nightDate": item["nightDate"]}
    follow = recheck_action(prev["action"], float(item["pFrost"]), float(item["costRatio"]))
    expr = "SET recheckPFrost = :p, recheckTmin = :tm, recheckAt = :t"
    names, values = {}, {":p": item["pFrost"], ":tm": item["tminForecast"],
                         ":t": datetime.now(IST).isoformat(timespec="seconds")}
    if follow:
        expr += ", firstAction = #a, #a = :a"  # "action" is a DynamoDB reserved word
        names["#a"] = "action"
        values[":a"] = follow
    try:
        decisions.update_item(Key=key, UpdateExpression=expr, ExpressionAttributeValues=values,
                              ConditionExpression="attribute_not_exists(recheckAt)",
                              **({"ExpressionAttributeNames": names} if names else {}))
    except ClientError as error:
        if error.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return {"skipped": "already re-checked tonight"}
        raise
    if not follow:
        return {"recheck": None}
    if not phone:  # opted out or a map-only demo field: the decision changes, nobody is messaged
        return {"recheck": follow, "skipped": "not messaged"}

    result = {"recheck": follow}
    try:
        sent = send_alert(phone, follow, float(item["pFrost"]), float(item["tminForecast"]),
                          f"voice/{item['nightDate']}/{item['fieldId']}-{follow}.mp3")
        _record_send(decisions, key, sent, prefix="recheck")
        if follow == "UPDATE" and item.get("farmerId"):
            _await_reply(item["farmerId"], "alert", item)
        result.update(sent)
    except (whatsapp.SendError, ClientError) as e:
        print(f"re-check send failed for {item['fieldId']}: {e}")
        _record_failure(decisions, key, e, prefix="recheck")
        result["error"] = str(e)
    return result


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


def _to_dynamo(values: dict) -> dict:
    """Floats -> Decimal (DynamoDB has no float type); drop None."""
    out = {}
    for k, v in values.items():
        if v is None:
            continue
        out[k] = Decimal(f"{v:.3f}") if isinstance(v, float) else v
    return out


def _await_reply(farmer_id: str, kind: str, item: dict) -> None:
    """Remember which question the farmer's next "1"/"2" answers (alert or morning check).

    Best effort: the message already went out, so a failure here is logged, not raised.
    """
    try:
        _ddb.Table(os.environ["FARMERS_TABLE"]).update_item(
            Key={"farmerId": farmer_id},
            UpdateExpression="SET awaiting = :a",
            ExpressionAttributeValues={":a": {"kind": kind, "fieldId": item["fieldId"],
                                              "nightDate": item["nightDate"],
                                              "askedAt": datetime.now(IST).isoformat(timespec="seconds")}},
        )
    except ClientError as e:
        print(f"could not record awaited reply for {farmer_id}: {e}")


MORNING_TEXT = ("सुप्रभात! क्या आज सुबह आपके खेत में पाला दिखा (पत्तों पर सफ़ेद परत)? "
                "जवाब दें: 1 = हाँ, 2 = नहीं। आपका जवाब अगली चेतावनी को और सटीक बनाता है।")


def morning_check(night: date, dry_run: bool = False) -> dict:
    """7:30 AM: ask whether frost came, for alerted fields and near misses. Replies become labels."""
    farmers = {f["farmerId"]: f for f in _scan(_ddb.Table(os.environ["FARMERS_TABLE"]))}
    decisions = _ddb.Table(os.environ["DECISIONS_TABLE"])
    items, kwargs = [], {"IndexName": "byNight", "KeyConditionExpression": Key("nightDate").eq(night.isoformat())}
    while True:
        page = decisions.query(**kwargs)
        items += page["Items"]
        if "LastEvaluatedKey" not in page:
            break
        kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]

    asked = []
    for item in items:
        if not (item.get("delivery") == "sent" or float(item.get("pFrost", 0)) >= MORNING_ASK_P):
            continue
        farmer = farmers.get(item.get("farmerId"), {})
        if dry_run or not farmer.get("phone") or farmer.get("optedOut"):
            continue
        key = {"fieldId": item["fieldId"], "nightDate": item["nightDate"]}
        try:
            decisions.update_item(Key=key, UpdateExpression="SET morningAskedAt = :t",
                                  ConditionExpression="attribute_not_exists(morningAskedAt)",
                                  ExpressionAttributeValues={":t": datetime.now(IST).isoformat(timespec="seconds")})
        except ClientError as e:
            if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
                continue  # already asked (a retry of this run)
            raise
        try:
            whatsapp.send_text(farmer["phone"], MORNING_TEXT)
            _await_reply(farmer["farmerId"], "morning", item)
            asked.append(item["fieldId"])
        except (whatsapp.SendError, ClientError) as e:
            print(f"morning question failed for {item['fieldId']}: {e}")
    print(f"morning after {night}: {len(items)} decisions, asked {len(asked)}")
    return {"night": night.isoformat(), "asked": asked}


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
    if event.get("morning"):  # 7:30 AM asks about the night that just ended
        night = (date.fromisoformat(event["nightDate"]) if event.get("nightDate")
                 else datetime.now(IST).date() - timedelta(days=1))
        return morning_check(night, bool(event.get("dryRun")))
    night = (datetime.fromisoformat(event["nightDate"]).date() if event.get("nightDate")
             else datetime.now(IST).date())
    send_quiet = bool(event.get("sendQuiet"))
    dry_run = bool(event.get("dryRun"))
    recheck = bool(event.get("recheck"))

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
        for field in fields:
            scored = score_field(field, mins, night)
            action, p, tmin_mean = scored["action"], scored["pFrost"], scored["tminForecast"]
            item = {
                "fieldId": field["fieldId"], "nightDate": night.isoformat(), "cellId": cell,
                "farmerId": field["farmerId"], **_to_dynamo(scored),
                "decidedAt": datetime.now(IST).isoformat(timespec="seconds"),
            }
            result = {k: (float(v) if isinstance(v, Decimal) else v) for k, v in item.items()}
            results.append(result)

            should_send = action == "ALERT" or send_quiet
            if dry_run:
                continue
            key = {"fieldId": item["fieldId"], "nightDate": item["nightDate"]}
            farmer = farmers.get(field["farmerId"], {})
            # Replied STOP, or a map-only demo field: still decided (for the dashboard), never messaged.
            messageable = not (farmer.get("optedOut") or farmer.get("channel") == "none")
            should_send = should_send and messageable
            phone = farmer.get("phone") if messageable else None
            if recheck:
                prev = decisions.get_item(Key=key).get("Item")
                if prev:  # decided at 2:30: follow up at most once
                    result.update(recheck_field(decisions, prev, item, phone))
                    continue
                # no 2:30 decision (run failed or field added since): decide for the first time below
            if not claim_send(decisions, item):
                result["skipped"] = "already decided for this night"
                continue
            if not should_send:
                continue

            try:
                sent = send_alert(phone, action, p, tmin_mean,
                                  f"voice/{item['nightDate']}/{item['fieldId']}-{action}.mp3")
                _record_send(decisions, key, sent)
                if action == "ALERT":
                    _await_reply(field["farmerId"], "alert", item)
                result.update(sent)
            except (whatsapp.SendError, ClientError) as e:
                print(f"send failed for {item['fieldId']}: {e}")
                _record_failure(decisions, key, e)
                result["error"] = str(e)

    print(f"night {night}{' re-check' if recheck else ''}: {len(results)} fields, "
          f"{sum(r['action'] == 'ALERT' for r in results)} alerts, "
          f"{sum(bool(r.get('recheck')) for r in results)} follow-ups")
    return {"night": night.isoformat(), "results": results}
