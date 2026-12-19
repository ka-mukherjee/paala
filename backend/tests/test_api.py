import importlib.util
import json
import os
from decimal import Decimal
from pathlib import Path

os.environ.setdefault("AWS_DEFAULT_REGION", "ap-south-1")
# Load src/api/app.py under its own name: the notify Lambda also has an app.py.
_spec = importlib.util.spec_from_file_location(
    "api_app", Path(__file__).resolve().parent.parent / "src" / "api" / "app.py")
api = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(api)


def test_public_view_hides_contact_details_and_rounds_location():
    decision = {"fieldId": "f_1", "nightDate": "2026-12-19", "cellId": "29.50_74.25", "farmerId": "wa-abc",
                "pFrost": Decimal("0.412"), "membersBelow": Decimal("21"), "action": "ALERT",
                "messageId": "SM123", "voiceMessageId": "SM124"}
    field = {"lat": Decimal("29.581234"), "lon": Decimal("74.323456"), "phone": "919876543210"}
    row = api.public_view(decision, field)
    assert "farmerId" not in row and "messageId" not in row and "phone" not in json.dumps(row)
    assert row["lat"] == 29.58 and row["lon"] == 74.32
    assert row["pFrost"] == 0.412 and row["membersBelow"] == 21 and row["voice"] is True
    assert row["village"] == "Cell 29.50_74.25" and row["reply"] is None


def test_summary_counts_per_night():
    rows = api.summarise([
        {"nightDate": "2026-12-19", "action": "ALERT", "sentAt": "t", "delivery": "read", "reply": "1"},
        {"nightDate": "2026-12-19", "action": "ALL_CLEAR", "firstAction": "ALERT", "sentAt": "t"},
        {"nightDate": "2026-12-19", "action": "QUIET"},
        {"nightDate": "2026-12-18", "action": "ALERT", "morningFrost": True},
    ])
    assert [r["nightDate"] for r in rows] == ["2026-12-19", "2026-12-18"]
    tonight = rows[0]
    assert (tonight["fields"], tonight["alerts"], tonight["allClear"], tonight["delivered"], tonight["irrigated"]) == (3, 2, 1, 1, 1)
    assert rows[1]["frostSeen"] == 1


def test_bad_night_is_rejected():
    assert api.handler({"rawPath": "/decisions", "queryStringParameters": {"night": "tonight"}}, None)["statusCode"] == 400
