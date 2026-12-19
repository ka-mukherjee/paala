"""Render the Hindi voice note to a local mp3 with Polly, the same words the Lambda speaks. Sends nothing.

    python scripts/voice_sample.py                      # ALERT at 32% -> voice_ALERT_32.mp3
    python scripts/voice_sample.py --action ALL_CLEAR --p 0.1 --voice Aditi

Needs AWS credentials with polly:SynthesizeSpeech (any region with hi-IN voices; default ap-south-1).
"""

import argparse
import os
import sys
from pathlib import Path

os.environ.setdefault("AWS_REGION", "ap-south-1")
os.environ.setdefault("AWS_DEFAULT_REGION", os.environ["AWS_REGION"])
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src" / "notify"))

import voice  # noqa: E402  (needs the path above)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--action", default="ALERT", choices=["ALERT", "UPDATE", "ALL_CLEAR"])
    ap.add_argument("--p", type=float, default=0.32, help="frost probability to speak, 0..1")
    ap.add_argument("--voice", default=os.environ.get("POLLY_VOICE", "Kajal"))
    ap.add_argument("--out", type=Path)
    args = ap.parse_args()

    text = voice.script(args.action, args.p)
    audio = voice._polly.synthesize_speech(
        Text=text, OutputFormat="mp3", VoiceId=args.voice, LanguageCode="hi-IN",
        Engine="standard" if args.voice in voice._STANDARD_ONLY else "neural",
    )["AudioStream"].read()
    out = args.out or Path(f"voice_{args.action}_{round(args.p * 100)}.mp3")
    out.write_bytes(audio)
    print(f"{text}\n-> {out} ({len(audio) // 1024} KB, {args.voice})")


if __name__ == "__main__":
    main()
