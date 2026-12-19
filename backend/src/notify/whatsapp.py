"""WhatsApp sender with retries (exponential backoff + full jitter).

MESSAGING_PROVIDER picks the API:
- meta:   WhatsApp Cloud API. Sending to real users needs Meta business verification.
- twilio: Twilio WhatsApp sandbox. Each recipient first sends "join <code>" to the sandbox number.
"""

import base64
import json
import os
import random
import time
import urllib.error
import urllib.parse
import urllib.request

import boto3

_ssm = boto3.client("ssm")
_cache: dict[str, str] = {}


def _param(name: str) -> str:
    if name not in _cache:
        full = f"{os.environ['SSM_PREFIX']}/{name}"
        _cache[name] = _ssm.get_parameter(Name=full, WithDecryption=True)["Parameter"]["Value"]
    return _cache[name]


class SendError(Exception):
    pass


def _meta_request(to: str, body: str | None, media_url: str | None = None):
    url = (f"https://graph.facebook.com/{os.environ.get('GRAPH_API_VERSION', 'v23.0')}"
           f"/{_param('phone-number-id')}/messages")
    message = ({"type": "audio", "audio": {"link": media_url}} if media_url
               else {"type": "text", "text": {"body": body}})
    data = json.dumps({"messaging_product": "whatsapp", "to": to, **message}).encode()
    headers = {"Authorization": f"Bearer {_param('token')}", "Content-Type": "application/json"}
    return url, data, headers, lambda resp: resp["messages"][0]["id"]


def twilio_address(phone: str) -> str:
    """Turn a farmer's stored phone (Meta style, e.g. "919876543210") into Twilio's "whatsapp:+919876543210"."""
    digits = phone.strip().removeprefix("whatsapp:").translate(str.maketrans("", "", " -()"))
    digits = digits.removeprefix("+")
    # No guessing: a 10-digit number without its country code is rejected, not assumed to be Indian.
    if not (digits.isascii() and digits.isdigit() and 11 <= len(digits) <= 15):
        raise SendError(f"phone ending {phone[-4:]!r} needs country code + number, e.g. 91XXXXXXXXXX")
    return f"whatsapp:+{digits}"


def _twilio_request(to: str, body: str | None, media_url: str | None = None):
    sid = _param("twilio-account-sid")
    url = f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json"
    form = {"From": "whatsapp:" + _param("twilio-from").removeprefix("whatsapp:"), "To": twilio_address(to)}
    if body:
        form["Body"] = body
    if media_url:
        form["MediaUrl"] = media_url  # Twilio fetches the file itself, so the URL must be public or presigned
    data = urllib.parse.urlencode(form).encode()
    auth = base64.b64encode(f"{sid}:{_param('twilio-auth-token')}".encode()).decode()
    headers = {"Authorization": f"Basic {auth}", "Content-Type": "application/x-www-form-urlencoded"}
    return url, data, headers, lambda resp: resp["sid"]


_PROVIDERS = {"meta": _meta_request, "twilio": _twilio_request}


def send_text(to: str, body: str, attempts: int = 3) -> str:
    """Send a text message and return the provider's message id."""
    return _send(to, body, None, attempts)


def send_audio(to: str, media_url: str, attempts: int = 3) -> str:
    """Send an audio file (an mp3 the provider downloads from media_url) and return the message id."""
    return _send(to, None, media_url, attempts)


def _send(to: str, body: str | None, media_url: str | None, attempts: int) -> str:
    """Shared POST with retries on 429 and 5xx only."""
    provider = os.environ.get("MESSAGING_PROVIDER", "meta")
    if provider not in _PROVIDERS:
        raise SendError(f"unknown MESSAGING_PROVIDER {provider!r}")
    url, data, headers, message_id = _PROVIDERS[provider](to, body, media_url)

    for attempt in range(attempts):
        try:
            req = urllib.request.Request(url, data=data, headers=headers, method="POST")
            with urllib.request.urlopen(req, timeout=15) as resp:
                return message_id(json.load(resp))
        except urllib.error.HTTPError as e:
            detail = e.read().decode(errors="replace")[:500]
            if e.code != 429 and e.code < 500:
                raise SendError(f"HTTP {e.code}: {detail}") from e  # 4xx won't fix itself
            last = f"HTTP {e.code}: {detail}"
        except urllib.error.URLError as e:
            last = f"network: {e.reason}"
        if attempt < attempts - 1:
            time.sleep(random.uniform(0, 0.5 * 2 ** attempt))
    raise SendError(f"gave up after {attempts} attempts: {last}")
