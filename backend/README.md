# backend

Owner: Krishnarjun (@ka-mukherjee)

An AWS SAM app in `ap-south-1`. One template (`template.yaml`) deploys everything:

| Piece | What |
|---|---|
| `NotifyFunction` (Python 3.13, `src/notify/`) | Scores every field, decides, sends Hindi text + Polly voice note, runs the re-check and morning question |
| `WebhookFunction` (Node 22 TypeScript, `src/webhook/`) | WhatsApp inbound: sign-up conversation, replies, STOP; delivery receipts |
| `ApiFunction` (Python 3.13, `src/api/`) | Read-only HTTP API for the dashboard |
| DynamoDB | Farmers, Fields, Decisions, Inbox (see [`../docs/contracts.md`](../docs/contracts.md)) |
| S3 + Polly | Voice notes (private bucket, 7-day lifecycle, one-hour presigned links) |
| EventBridge Scheduler | 2:30 PM, 5 PM, 7:30 AM IST |
| Amazon Location | API key restricted to map tiles, for the dashboard |
| CloudWatch + SNS + Budgets | Alarm on notify errors and a monthly budget, both emailed (only if `AlertEmail` is set) |

The scoring runs in one Lambda rather than a Step Functions pipeline. It fetches the ensemble once per 0.25° cell, not once per field, so a few hundred fields fit comfortably in its 5-minute limit. At district scale (thousands of cells), the per-cell fetch is the piece to fan out with a Step Functions Map.

## Daily runs

EventBridge Scheduler, `Asia/Kolkata`. `AlertSchedule=DISABLED` turns all three off while testing.

| Time | Event | What it does |
|---|---|---|
| 2:30 PM | `{}` | Scores every field once: crop stage → danger temperature → calibrated `P(frost)` from the 51-member ECMWF ensemble → alert if `P ≥ C/L`. One decision per field per night (conditional write), so a retry never double-sends. |
| 5 PM | `{"recheck": true}` | Newer forecast. At most one follow-up per field: `UPDATE` if a quiet field is now `≥ C/L + 0.10`, `ALL_CLEAR` if an alerted field is now `< C/L − 0.15`. The gap stops flip-flopping. |
| 7:30 AM | `{"morning": true}` | Asks "Did you see frost?" to everyone who was alerted or had at least a 10% chance. The answers are field truth for recalibration. |

Every alert is a Hindi text and then a Polly voice note (`PollyVoice`, default Kajal). If the voice note fails, the text still counts, and the error is stored as `voiceError`.

Manual runs: `{"dryRun": true}` decides without writing or sending. `{"sendQuiet": true}` also messages quiet fields (text only). `{"nightDate": "YYYY-MM-DD"}` picks the night.

## Farmer conversation (webhook)

`src/webhook/conversation.ts` is a pure state machine: no AWS calls, tested with `npm test`. `index.ts` applies its effects.

1. Any first message → asks for a location pin.
2. Location → asks for the crop: 1 mustard, 2 potato, 3 gram, 4 wheat (or the name in Hindi or English).
3. Crop → asks for sowing: days ago (`45`) or a date (`15/10`).
4. Sowing → "Can you irrigate tonight if needed?" 1 yes / 2 no. That sets the cost ratio: 0.3 or 0.5.
5. Done: the field is created and the farmer is told which stage the crop is in.

After an alert, `1`/`2` records whether they irrigated. After the morning question, it records whether frost was seen. These answers count only within 18 hours of the question. `STOP`/`बंद` opts out, `START` opts back in, and `NEW`/`नया` adds another field. Devanagari digits work too.

Replies go out through the Twilio Messages API, not TwiML, because the Twilio trial ignores TwiML replies on WhatsApp. Delivery receipts move `delivery` forward only (`sent` → `delivered` → `read`).

## API

`GET /decisions?night=YYYY-MM-DD` and `GET /summary?days=14`. The shapes are in [`../docs/contracts.md`](../docs/contracts.md). It returns no phone numbers or farmer IDs, and it rounds locations to about 1 km.

## Deploy

Needs the AWS CLI (signed in), SAM CLI, Python 3.13 and Node 22.

```
cd backend
sam build
sam deploy --guided --stack-name paala-dev --region ap-south-1 --capabilities CAPABILITY_IAM
python scripts/configure_whatsapp.py twilio      # stores Twilio settings in Parameter Store (asks for them)
python scripts/seed_demo.py --demo-fields 40     # 40 demo fields around Sri Ganganagar / Hanumangarh (never messaged)
```

Parameters: `MessagingProvider` (`twilio` or `meta`), `AlertSchedule`, `PollyVoice` (`Kajal` neural, `Aditi` standard), `AlertEmail`, `MonthlyBudgetUsd` (default 10).

Outputs: `WebhookUrl` (paste into Twilio as both the incoming-message URL and the status callback, POST), `ApiUrl` (the dashboard's `NEXT_PUBLIC_API_URL`), `MapKeyName`, `NotifyFunctionName`.

## Without AWS

```
python scripts/preview_tonight.py                        # tonight, live ensemble -> dashboard/data/decisions.preview.json
python scripts/preview_tonight.py --replay 2024-12-15    # a past night from the archived day-ahead forecast
python scripts/send_test_whatsapp.py                     # one Twilio sandbox message from the laptop
python scripts/voice_sample.py                           # the alert voice note as a local mp3 (needs Polly access)
```

## Tests

```
python -m pytest -q tests          # notify + api (fakes for DynamoDB, S3, Polly, WhatsApp)
cd src/webhook && npm test         # conversation state machine
npx tsc --noEmit                   # webhook types
sam validate --lint --region ap-south-1
```

## WhatsApp provider

`MessagingProvider` picks the sender. The default is `twilio`, because Meta restricts our test number until the business is verified.

Twilio sandbox setup:

1. In the Twilio Console, open Messaging → Try WhatsApp, and send the `join <code>` message from each demo phone. On the free trial the sandbox number belongs to the account, and recipients must be verified.
2. `python scripts/configure_whatsapp.py twilio` stores the settings in Parameter Store.
3. After `sam deploy`, paste `WebhookUrl` into the sandbox settings as both "When a message comes in" and "Status callback URL" (POST). The webhook checks Twilio's signature against this exact URL.

Sandbox limits:

- Recipients must re-send the join message every few days.
- Free-form messages only reach a phone within 24 hours of its last message to the sandbox. Have demo phones message the sandbox before an alert run.
- In production, alerts would use an approved WhatsApp template, which has no 24-hour limit.
