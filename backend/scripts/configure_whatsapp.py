"""Store missing WhatsApp settings interactively, without command-line secrets."""
from getpass import getpass
import sys
import boto3


def main():
    if not sys.stdin.isatty():
        raise SystemExit("Interactive terminal required.")
    session = boto3.Session(profile_name="winterhack", region_name="ap-south-1")
    account = session.client("sts").get_caller_identity()["Account"]
    if input(f"Use account {account} in Mumbai? Type yes: ") != "yes":
        return
    ssm = session.client("ssm")
    for name in ("phone-number-id", "app-secret", "token", "verify-token"):
        path = "/paala/whatsapp/" + name
        try:
            ssm.get_parameter(Name=path, WithDecryption=False)
        except ssm.exceptions.ParameterNotFound:
            value = getpass(name + " (hidden): ").strip()
            if not value or (name == "phone-number-id" and not value.isdigit()):
                raise SystemExit("Invalid input. Run again to resume.")
            ssm.put_parameter(Name=path, Type="SecureString", Value=value, Overwrite=False)
            print(name, "saved")
        else:
            print(name, "already configured")


if __name__ == "__main__":
    main()
