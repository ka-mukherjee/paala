import os
import sys
from datetime import date
from pathlib import Path

os.environ.setdefault("AWS_DEFAULT_REGION", "ap-south-1")
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src" / "notify"))

import pytest  # noqa: E402
from botocore.exceptions import ClientError  # noqa: E402

import app  # noqa: E402
import forecast  # noqa: E402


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
