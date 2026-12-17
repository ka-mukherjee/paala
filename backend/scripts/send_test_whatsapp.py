"""Send one WhatsApp message through the Twilio sandbox from this laptop. No AWS needed.

First send the sandbox's "join <code>" message from the receiving phone.
Run: python scripts/send_test_whatsapp.py
"""
from getpass import getpass
from pathlib import Path
import os
import sys

os.environ.setdefault("AWS_DEFAULT_REGION", "ap-south-1")
os.environ["MESSAGING_PROVIDER"] = "twilio"
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src" / "notify"))
import whatsapp  # noqa: E402


def main():
    if not sys.stdin.isatty():
        raise SystemExit("Interactive terminal required.")
    whatsapp._cache.update({  # same keys the Lambda reads from Parameter Store
        "twilio-account-sid": input("Account SID (AC...): ").strip(),
        "twilio-auth-token": getpass("Auth token (hidden): ").strip(),
        "twilio-from": input("Sandbox number [+14155238886]: ").strip() or "+14155238886",
    })
    to = input("Receiving WhatsApp number, e.g. 91XXXXXXXXXX: ").strip()
    sid = whatsapp.send_text(to, "Paala test: पाला अलर्ट काम कर रहा है ✅")
    print("Sent. Twilio message id:", sid)


if __name__ == "__main__":
    main()
