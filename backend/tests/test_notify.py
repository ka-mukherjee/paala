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
def test_frost_probability_counts_members_below():
    p, below = app.frost_probability([1.0, 1.5, 2.5, 3.0], threshold=2.0)
    assert (p, below) == (0.5, 2)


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
