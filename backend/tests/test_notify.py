import base64
import json
import os
import sys
import urllib.parse
from datetime import date
from pathlib import Path

os.environ.setdefault("AWS_DEFAULT_REGION", "ap-south-1")
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src" / "notify"))

import pytest  # noqa: E402
from botocore.exceptions import ClientError  # noqa: E402

import app  # noqa: E402
import forecast  # noqa: E402
import voice  # noqa: E402
import whatsapp  # noqa: E402


# ---------- forecast ----------
def test_cell_id_snaps_to_quarter_degree():
    assert forecast.cell_id(29.58, 74.32) == "29.50_74.25"
    assert forecast.cell_id(29.63, 74.38) == "29.75_74.50"


def test_night_minimums_uses_only_tonights_window():
    times = [f"2026-12-17T{h:02d}:00" for h in range(24)] + [f"2026-12-18T{h:02d}:00" for h in range(24)]
    cold_afternoon = [5.0 if t == "2026-12-17T14:00" else 10.0 for t in times]  # outside window
    cold_dawn = [1.0 if t == "2026-12-18T06:00" else 10.0 for t in times]  # inside window
    payload = {"hourly": {"time": times, "temperature_2m": cold_afternoon,
                          "temperature_2m_member01": cold_dawn}}
    assert forecast.night_minimums(payload, date(2026, 12, 17)) == [10.0, 1.0]


# ---------- scoring and decision ----------
def test_ensemble_fraction_counts_members_below():
    p, below = app.ensemble_fraction([1.0, 1.5, 2.5, 3.0], threshold=2.0)
    assert (p, below) == (0.5, 2)


def test_score_field_uses_crop_stage_and_calibration(monkeypatch):
    monkeypatch.setattr(app, "CALIBRATION", {"a": 0.0, "b": 1.0, "sigma": 1.0})
    field = {"fieldId": "f_0001", "crop": "mustard", "sowingDate": "2026-10-20", "costRatio": 0.3}
    cold = app.score_field(field, [2.5, 3.0, 3.5], date(2026, 12, 19))  # flowering: danger at 3 deg C
    warm = app.score_field(field, [8.5, 9.0, 9.5], date(2026, 12, 19))
    assert cold["stage"] == "flowering" and cold["threshold"] == 3.0 and cold["daysAfterSowing"] == 60
    assert cold["pFrost"] == pytest.approx(0.5, abs=0.01) and cold["action"] == "ALERT"
    assert warm["pFrost"] < 0.001 and warm["action"] == "QUIET"
    assert cold["membersTotal"] == 3 and cold["pEnsemble"] == pytest.approx(1 / 3)


def test_dynamo_conversion_drops_none_and_uses_decimal():
    out = app._to_dynamo({"pFrost": 0.12345, "daysAfterSowing": None, "stage": "flowering", "membersBelow": 3})
    assert out == {"pFrost": app.Decimal("0.123"), "stage": "flowering", "membersBelow": 3}


@pytest.mark.parametrize("p,ratio,expected", [(0.30, 0.3, "ALERT"), (0.29, 0.3, "QUIET"), (0.9, 0.5, "ALERT")])
def test_cost_loss_rule(p, ratio, expected):
    assert app.decide(p, ratio) == expected


# ---------- one send per field-night ----------
class _CCF(ClientError):
    def __init__(self):
        super().__init__({"Error": {"Code": "ConditionalCheckFailedException", "Message": "exists"}}, "PutItem")


class FakeTable:
    """Mimics DynamoDB put_item with attribute_not_exists on the table key."""

    class meta:  # so table.meta.client.exceptions.ConditionalCheckFailedException also works
        class client:
            class exceptions:
                ConditionalCheckFailedException = _CCF

    def __init__(self):
        self.items = {}

    def put_item(self, Item, ConditionExpression=None, **_):
        key = (Item["fieldId"], Item["nightDate"])
        if ConditionExpression and "attribute_not_exists" in ConditionExpression and key in self.items:
            raise _CCF()
        self.items[key] = Item


def test_claim_send_allows_exactly_one_send_per_field_night():
    table = FakeTable()
    item = {"fieldId": "f_0001", "nightDate": "2026-12-17", "action": "ALERT"}
    assert app.claim_send(table, item) is True
    assert app.claim_send(table, dict(item)) is False  # retry of the same run
    assert app.claim_send(table, {**item, "nightDate": "2026-12-18"}) is True  # next night is new


def test_message_text_alert_has_percent_and_reply_options():
    text = app.message_text("ALERT", 0.7, 1.2)
    assert "70%" in text and "1 = कर दी" in text


# ---------- WhatsApp providers ----------
class _Resp:
    def __init__(self, payload):
        self._body = json.dumps(payload).encode()

    def read(self, *_):
        return self._body

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False


def _capture_sends(monkeypatch, payload):
    sent = []

    def fake_urlopen(req, timeout):
        sent.append(req)
        return _Resp(payload)

    monkeypatch.setattr(whatsapp.urllib.request, "urlopen", fake_urlopen)
    return sent


def test_twilio_posts_form_to_sandbox_and_returns_sid(monkeypatch):
    monkeypatch.setenv("MESSAGING_PROVIDER", "twilio")
    monkeypatch.setattr(whatsapp, "_cache", {
        "twilio-account-sid": "AC123", "twilio-auth-token": "tok", "twilio-from": "+14155238886"})
    sent = _capture_sends(monkeypatch, {"sid": "SM1"})

    assert whatsapp.send_text("919876543210", "पाला") == "SM1"
    req = sent[0]
    assert req.full_url == "https://api.twilio.com/2010-04-01/Accounts/AC123/Messages.json"
    form = urllib.parse.parse_qs(req.data.decode())
    assert form == {"From": ["whatsapp:+14155238886"], "To": ["whatsapp:+919876543210"], "Body": ["पाला"]}
    assert req.get_header("Authorization") == "Basic " + base64.b64encode(b"AC123:tok").decode()


@pytest.mark.parametrize("raw", ["919876543210", "+91 98765-43210", "whatsapp:+919876543210"])
def test_twilio_address_normalises_stored_phones(raw):
    assert whatsapp.twilio_address(raw) == "whatsapp:+919876543210"


@pytest.mark.parametrize("raw", ["9876543210", "9198765abc10", ""])
def test_twilio_address_rejects_numbers_without_country_code(raw):
    with pytest.raises(whatsapp.SendError):
        whatsapp.twilio_address(raw)


def test_meta_stays_the_default_provider(monkeypatch):
    monkeypatch.delenv("MESSAGING_PROVIDER", raising=False)
    monkeypatch.setattr(whatsapp, "_cache", {"phone-number-id": "123", "token": "t"})
    sent = _capture_sends(monkeypatch, {"messages": [{"id": "wamid.1"}]})

    assert whatsapp.send_text("919876543210", "hi") == "wamid.1"
    assert sent[0].full_url.endswith("/123/messages")


def test_unknown_provider_is_rejected(monkeypatch):
    monkeypatch.setenv("MESSAGING_PROVIDER", "sms")
    with pytest.raises(whatsapp.SendError):
        whatsapp.send_text("919876543210", "hi")


# ---------- voice note ----------
def test_twilio_audio_sends_media_url_without_body(monkeypatch):
    monkeypatch.setenv("MESSAGING_PROVIDER", "twilio")
    monkeypatch.setattr(whatsapp, "_cache", {
        "twilio-account-sid": "AC123", "twilio-auth-token": "tok", "twilio-from": "+17372508034"})
    sent = _capture_sends(monkeypatch, {"sid": "SM2"})

    assert whatsapp.send_audio("919876543210", "https://bucket.s3/v.mp3?sig=1") == "SM2"
    form = urllib.parse.parse_qs(sent[0].data.decode())
    assert form["MediaUrl"] == ["https://bucket.s3/v.mp3?sig=1"] and "Body" not in form


def test_meta_audio_uses_link(monkeypatch):
    monkeypatch.delenv("MESSAGING_PROVIDER", raising=False)
    monkeypatch.setattr(whatsapp, "_cache", {"phone-number-id": "123", "token": "t"})
    sent = _capture_sends(monkeypatch, {"messages": [{"id": "wamid.2"}]})

    whatsapp.send_audio("919876543210", "https://x/v.mp3")
    body = json.loads(sent[0].data)
    assert body["type"] == "audio" and body["audio"] == {"link": "https://x/v.mp3"}


@pytest.mark.parametrize("action,lead", [("ALERT", "पाला चेतावनी"), ("UPDATE", "पाला अपडेट"),
                                         ("ALL_CLEAR", "पाला अपडेट")])
def test_voice_script_is_spoken_style(action, lead):
    text = voice.script(action, 0.42)
    assert text.startswith(lead) and "42 प्रतिशत" in text and "=" not in text


def test_failed_voice_note_does_not_fail_the_alert(monkeypatch):
    texts = []
    monkeypatch.setattr(whatsapp, "send_text", lambda to, body: texts.append(body) or "SM1")

    def polly_down(text, key):
        raise ClientError({"Error": {"Code": "ServiceUnavailable", "Message": "down"}}, "SynthesizeSpeech")

    monkeypatch.setattr(voice, "synthesize", polly_down)
    sent = app.send_alert("919876543210", "ALERT", 0.7, 1.2, "voice/k.mp3")
    assert sent["messageId"] == "SM1" and "down" in sent["voiceError"] and len(texts) == 1


def test_quiet_test_message_has_no_voice(monkeypatch):
    monkeypatch.setattr(whatsapp, "send_text", lambda to, body: "SM1")
    monkeypatch.setattr(voice, "synthesize", lambda *_: pytest.fail("no voice for QUIET"))
    assert app.send_alert("919876543210", "QUIET", 0.1, 5.0, "voice/k.mp3") == {"messageId": "SM1"}


# ---------- 5 PM re-check ----------
@pytest.mark.parametrize("first,p,expected", [
    ("QUIET", 0.40, "UPDATE"),      # clearly above C/L now
    ("QUIET", 0.30, None),          # just above C/L: inside the band, stay quiet
    ("ALERT", 0.22, None),          # just below C/L: don't cancel an alert on a small dip
    ("ALERT", 0.05, "ALL_CLEAR"),   # risk has clearly gone
    ("ALERT", 0.90, None),          # still frost: the 2:30 alert stands, no repeat
    ("QUIET", 0.02, None),
])
def test_recheck_hysteresis(first, p, expected):
    assert app.recheck_action(first, p, 0.25) == expected


class FakeDecisions:
    """One decision item; update_item understands just enough SET syntax for app.py's updates."""

    def __init__(self, item):
        self.item = dict(item)

    def update_item(self, Key, UpdateExpression, ExpressionAttributeValues,
                    ConditionExpression=None, ExpressionAttributeNames=None):
        names = ExpressionAttributeNames or {}
        if ConditionExpression == "attribute_not_exists(recheckAt)" and "recheckAt" in self.item:
            raise _CCF()
        old = dict(self.item)  # DynamoDB reads every right-hand side from the item before the update
        for part in UpdateExpression.removeprefix("SET ").split(", "):
            lhs, rhs = part.split(" = ")
            self.item[names.get(lhs, lhs)] = (ExpressionAttributeValues[rhs] if rhs.startswith(":")
                                              else old.get(names.get(rhs, rhs)))


_TONIGHT = {"fieldId": "f_0001", "nightDate": "2026-12-19", "pFrost": 0.6, "tminForecast": 1.1,
            "costRatio": 0.25}


def test_recheck_sends_one_update_per_night(monkeypatch):
    table = FakeDecisions({**_TONIGHT, "action": "QUIET", "pFrost": 0.1})
    monkeypatch.setattr(app, "recheck_action", lambda first, p, ratio: "UPDATE")
    monkeypatch.setattr(app, "send_alert", lambda *a: {"messageId": "SM9"})

    first = app.recheck_field(table, dict(table.item), _TONIGHT, "919876543210")
    again = app.recheck_field(table, dict(table.item), _TONIGHT, "919876543210")

    assert first["recheck"] == "UPDATE" and again == {"skipped": "already re-checked tonight"}
    assert table.item["action"] == "UPDATE" and table.item["firstAction"] == "QUIET"
    assert table.item["recheckMessageId"] == "SM9" and table.item["recheckDelivery"] == "sent"
    assert "messageId" not in table.item  # the 5 PM send never overwrites the 2:30 message's fields


class FakeNightTable:
    """Decisions table for the morning check: byNight query + conditional update."""

    def __init__(self, items):
        self.items = items
        self.asked = set()

    def query(self, **_):
        return {"Items": self.items}

    def update_item(self, Key, ConditionExpression=None, **_):
        k = (Key["fieldId"], Key["nightDate"])
        if ConditionExpression and k in self.asked:
            raise _CCF()
        self.asked.add(k)


class FakeFarmers:
    def __init__(self, farmers):
        self.farmers = farmers
        self.awaiting = {}

    def scan(self, **_):
        return {"Items": self.farmers}

    def update_item(self, Key, ExpressionAttributeValues, **_):
        self.awaiting[Key["farmerId"]] = ExpressionAttributeValues[":a"]


def test_morning_asks_alerted_and_near_miss_fields_once(monkeypatch):
    night = "2026-12-18"
    decisions = FakeNightTable([
        {"fieldId": "f1", "nightDate": night, "farmerId": "a", "pFrost": 0.6, "delivery": "sent"},
        {"fieldId": "f2", "nightDate": night, "farmerId": "b", "pFrost": 0.15},   # near miss
        {"fieldId": "f3", "nightDate": night, "farmerId": "c", "pFrost": 0.01},   # clearly safe
        {"fieldId": "f4", "nightDate": night, "farmerId": "d", "pFrost": 0.9},    # opted out
    ])
    farmers = FakeFarmers([{"farmerId": x, "phone": f"91987654321{i}"} for i, x in enumerate("abc")]
                          + [{"farmerId": "d", "phone": "919876543219", "optedOut": True}])
    tables = {"decisions": decisions, "farmers": farmers}
    monkeypatch.setenv("DECISIONS_TABLE", "decisions")
    monkeypatch.setenv("FARMERS_TABLE", "farmers")
    monkeypatch.setattr(app._ddb, "Table", lambda name: tables[name])
    texts = []
    monkeypatch.setattr(whatsapp, "send_text", lambda to, body: texts.append(to) or "SM")

    first = app.morning_check(date(2026, 12, 18))
    again = app.morning_check(date(2026, 12, 18))
    assert first["asked"] == ["f1", "f2"] and again["asked"] == []
    assert len(texts) == 2 and farmers.awaiting["a"]["kind"] == "morning"


def test_recheck_with_nothing_to_say_records_but_sends_nothing(monkeypatch):
    table = FakeDecisions({**_TONIGHT, "action": "ALERT"})
    monkeypatch.setattr(app, "recheck_action", lambda first, p, ratio: None)
    monkeypatch.setattr(app, "send_alert", lambda *a: pytest.fail("nothing to send"))

    assert app.recheck_field(table, dict(table.item), _TONIGHT, "919876543210") == {"recheck": None}
    assert table.item["action"] == "ALERT" and table.item["recheckPFrost"] == 0.6
