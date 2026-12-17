"""WhatsApp Cloud API sender with retries (exponential backoff + full jitter)."""

import json
import os
import random
import time
import urllib.error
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


def send_text(to: str, body: str, attempts: int = 3) -> str:
    """Send a text message and return WhatsApp's message id. Retries 429 and 5xx only."""
    url = (f"https://graph.facebook.com/{os.environ.get('GRAPH_API_VERSION', 'v23.0')}"
           f"/{_param('phone-number-id')}/messages")
    data = json.dumps({
        "messaging_product": "whatsapp",
        "to": to,
        "type": "text",
        "text": {"body": body},
    }).encode()
    headers = {"Authorization": f"Bearer {_param('token')}", "Content-Type": "application/json"}

    for attempt in range(attempts):
        try:
            req = urllib.request.Request(url, data=data, headers=headers, method="POST")
            with urllib.request.urlopen(req, timeout=15) as resp:
                return json.load(resp)["messages"][0]["id"]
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
