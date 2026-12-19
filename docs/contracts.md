# Shared contracts

What the backend writes and the dashboard reads. Change these in a PR together with the code that uses them.

## DynamoDB tables

All tables are on-demand, named `<stack>-<table>`.

| Table | Keys and indexes | Written by |
|---|---|---|
| Farmers | PK `farmerId`; GSI `byPhone` on `phone` | webhook (sign-up, STOP/START, `awaiting` cleared on reply); notify (`awaiting` set) |
| Fields | PK `farmerId`, SK `fieldId`; GSI `byCell` on `cellId` | webhook (sign-up), `seed_demo.py` |
| Decisions | PK `fieldId`, SK `nightDate`; GSI `byNight` on `nightDate`; GSI `byMessage` on `messageId` | notify (decide, send, re-check, morning ask); webhook (delivery, reply, morning answer) |
| Inbox | PK `eventKey`; TTL `expiresAt` (7 days) | webhook (drops repeated Meta/Twilio events) |

### Farmer

| Attribute | Notes |
|---|---|
| `farmerId` | `wa-` + first 12 hex of sha256(phone). Demo farmers are `demo-NN`. |
| `phone` | E.164 without `+`. Absent for demo farmers. |
| `language` | `hi` |
| `channel` | `whatsapp`, or `none` for demo farmers (never messaged) |
| `onboarding` | `location` → `crop` → `sowing` → `irrigate` → `done` |
| `draft` | partial field while signing up: `lat`, `lon`, `crop`, `sowingDate` |
| `consentAt` | ISO time sign-up finished |
| `optedOut` | `true` after STOP; nothing is sent until START |
| `awaiting` | `{kind: "alert" \| "morning", fieldId, nightDate, askedAt}`: what a bare `1`/`2` answers (valid 18 h) |

### Field

`fieldId` (`f_` + random hex, demo `d_0001`…), `lat`, `lon`, `cellId` (0.25° cell centre, `29.50_74.25`), `crop` (`mustard` `potato` `gram` `wheat`), `sowingDate` (`YYYY-MM-DD`), `canIrrigate`, `costRatio` (0.3 if they can irrigate, 0.5 if not), `village` (demo only), `createdAt`, `source`.

## Decision item

One per field per night, written at 2:30 PM IST:

```json
{
  "fieldId": "f_3fa1c2",
  "nightDate": "2026-12-17",
  "farmerId": "wa-9c1d0e4b7a21",
  "cellId": "29.50_74.25",
  "crop": "mustard",
  "stage": "flowering",
  "daysAfterSowing": 64,
  "threshold": 3.0,
  "tminForecast": 3.1,
  "tminSpread": 1.2,
  "pFrost": 0.46,
  "pEnsemble": 0.49,
  "membersBelow": 25,
  "membersTotal": 51,
  "costRatio": 0.3,
  "action": "ALERT",
  "decidedAt": "2026-12-17T14:30:04+05:30",
  "messageId": "SMxxxxxxxx",
  "voiceMessageId": "SMyyyyyyyy",
  "sentAt": "2026-12-17T14:30:06+05:30",
  "delivery": "read",
  "reply": "1",
  "recheckAt": "2026-12-17T17:00:03+05:30",
  "recheckPFrost": 0.52,
  "recheckTmin": 2.8,
  "morningAskedAt": "2026-12-18T07:30:02+05:30",
  "morningFrost": true
}
```

- `action`: `ALERT` or `QUIET` at 2:30 PM. The 5 PM re-check can change it to `UPDATE` (was QUIET, now `pFrost ≥ C/L + 0.10`) or `ALL_CLEAR` (was ALERT, now `pFrost < C/L − 0.15`). The original is then kept in `firstAction`, and the follow-up's send fields are prefixed `recheck` (`recheckMessageId`, `recheckSentAt`, `recheckDelivery`).
- `pFrost` is the calibrated probability the Lambda decides on. `pEnsemble = membersBelow / membersTotal` is the raw vote, stored for comparison.
- `delivery`: `sent` → `delivered` → `read`, only ever moving forward; `failed`/`undelivered` never overwrites a delivery. `FAILED` with `sendError` means the API call itself failed.
- `voiceError` is set if the text went out but the voice note didn't. The text is what counts.
- `reply`: `"1"` irrigated, `"2"` couldn't. `morningFrost`: the farmer's 7:30 AM answer.
- Fields of farmers who opted out, demo farmers and fields without a phone are still scored, but nothing is sent (`delivery` absent).

## API (`ApiUrl` output, GET only, CORS `*`)

No phone numbers or farmer IDs are returned, and locations are rounded to 2 decimals (~1 km).

`GET /decisions?night=YYYY-MM-DD` (default tonight, IST): an array sorted by `pFrost`, highest first.

```json
[{
  "fieldId": "f_3fa1c2", "nightDate": "2026-12-17", "cellId": "29.50_74.25",
  "village": "Cell 29.50_74.25", "lat": 29.51, "lon": 74.28, "canIrrigate": true,
  "crop": "mustard", "stage": "flowering", "daysAfterSowing": 64,
  "threshold": 3.0, "tminForecast": 3.1, "tminSpread": 1.2,
  "pFrost": 0.46, "pEnsemble": 0.49, "membersBelow": 25, "membersTotal": 51,
  "costRatio": 0.3, "action": "ALERT", "firstAction": null, "recheckPFrost": 0.52,
  "decidedAt": "…", "sentAt": "…", "delivery": "read", "voice": true,
  "reply": "1", "morningFrost": true
}]
```

`GET /summary?days=14` (1–60): one row per night, newest first.

```json
[{ "nightDate": "2026-12-17", "fields": 40, "alerts": 6, "allClear": 1, "sent": 6, "delivered": 6,
   "irrigated": 4, "couldNot": 1, "frostSeen": 3, "noFrost": 2 }]
```

Errors: `400 {"error": "…"}` for a bad `night` or `days`.

## Calibration file

`backend/src/notify/calibration.json` is written by `science/backtest.py`:

```json
{ "a": 0.338, "b": 0.944, "sigma": 1.765, "fittedOn": "2024-02-04..2025-02-28 (Dec-Feb)",
  "pairs": 2377, "stations": 21, "model": "ecmwf_ifs025", "generatedAt": "…" }
```

Corrected minimum = `a + b × forecast`; `P(frost) = Φ((threshold − corrected) / max(sigma, ensemble spread))`.
