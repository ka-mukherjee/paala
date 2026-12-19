"""Hindi voice note: Polly speaks the alert, S3 holds the mp3, a presigned URL hands it to WhatsApp.

The bucket stays private. The URL works for one hour, long enough for Twilio or Meta to fetch it once.
"""

import os

import boto3
from botocore.config import Config

# Polly voices that only exist on the standard engine; everything else is asked for as neural.
_STANDARD_ONLY = {"Aditi"}
URL_SECONDS = 3600

_polly = boto3.client("polly")
_region = os.environ.get("AWS_REGION", "ap-south-1")
# Regional endpoint + SigV4: a global-endpoint URL redirects for new buckets and the signature then fails.
_s3 = boto3.client("s3", endpoint_url=f"https://s3.{_region}.amazonaws.com",
                   config=Config(signature_version="s3v4", s3={"addressing_style": "virtual"}))


def script(action: str, p_frost: float) -> str:
    """What the voice says: short and spoken-style, no "1 = ..." reply codes that read badly aloud."""
    pct = int(round(p_frost * 100))
    if action == "ALL_CLEAR":
        return f"पाला अपडेट। आज रात पाले का खतरा अब कम है, {pct} प्रतिशत। आज सिंचाई की ज़रूरत नहीं।"
    lead = "पाला अपडेट। " if action == "UPDATE" else "पाला चेतावनी। "
    return (lead + f"आज रात आपके खेत में पाला पड़ने की {pct} प्रतिशत संभावना है। "
            "शाम सात बजे से पहले हल्की सिंचाई कर दें। सिंचाई के बाद एक लिखकर जवाब दें।")


def synthesize(text: str, key: str) -> str:
    """Speak text with Polly, store it at key in the voice bucket, return a presigned GET URL."""
    voice = os.environ.get("POLLY_VOICE", "Kajal")
    audio = _polly.synthesize_speech(
        Text=text, OutputFormat="mp3", VoiceId=voice, LanguageCode="hi-IN",
        Engine="standard" if voice in _STANDARD_ONLY else "neural",
    )["AudioStream"].read()
    bucket = os.environ["VOICE_BUCKET"]
    _s3.put_object(Bucket=bucket, Key=key, Body=audio, ContentType="audio/mpeg")
    return _s3.generate_presigned_url("get_object", Params={"Bucket": bucket, "Key": key},
                                      ExpiresIn=URL_SECONDS)
