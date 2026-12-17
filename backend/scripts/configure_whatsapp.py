"""Store missing WhatsApp settings interactively, without command-line secrets.

Usage: python scripts/configure_whatsapp.py [twilio|meta]    (default: twilio)
"""
from getpass import getpass
import sys
import boto3

PARAMS = {
    "twilio": ("twilio-account-sid", "twilio-auth-token", "twilio-from"),
    "meta": ("phone-number-id", "app-secret", "token", "verify-token"),
}
SECRET = {"twilio-auth-token", "app-secret", "token", "verify-token"}
VALID = {
    "phone-number-id": str.isdigit,
    "twilio-account-sid": lambda v: v.startswith("AC") and len(v) == 34,
    "twilio-from": lambda v: v.removeprefix("whatsapp:").startswith("+"),  # e.g. +14155238886
}


def main():
    provider = sys.argv[1] if len(sys.argv) > 1 else "twilio"
    if provider not in PARAMS:
        raise SystemExit(__doc__)
    if not sys.stdin.isatty():
        raise SystemExit("Interactive terminal required.")
    session = boto3.Session(profile_name="winterhack", region_name="ap-south-1")
    account = session.client("sts").get_caller_identity()["Account"]
    if input(f"Use account {account} in Mumbai? Type yes: ") != "yes":
        return
    ssm = session.client("ssm")
    for name in PARAMS[provider]:
        path = "/paala/whatsapp/" + name
        try:
            ssm.get_parameter(Name=path, WithDecryption=False)
        except ssm.exceptions.ParameterNotFound:
            ask = getpass if name in SECRET else input
            value = ask(name + (" (hidden): " if name in SECRET else ": ")).strip()
            if not value or not VALID.get(name, bool)(value):
                raise SystemExit("Invalid input. Run again to resume.")
            ssm.put_parameter(Name=path, Type="SecureString", Value=value, Overwrite=False)
            print(name, "saved")
        else:
            print(name, "already configured")


if __name__ == "__main__":
    main()
