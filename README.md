# Paala (पाला)

**The frost call that comes before sunset.**

Before sunset, Paala tells a rabi farmer whether their field needs a light evening irrigation tonight to survive ground frost. The answer arrives as a Hindi text and voice note on WhatsApp, and only when protecting the crop is worth the cost. On every other night it stays silent.

Built for **Winter Hacks 2026: Deploy Or Die** (Dec 17–20, 2026). All work in this repo was started after the event opened at 8 AM IST, Dec 17.

## What's live

- **Dashboard:** https://main.d15towl6v6i279.amplifyapp.com (AWS Amplify, Mumbai). The **Live** view shows tonight's decisions from the deployed API.
- **Backend:** the SAM stack `paala-dev` runs in Mumbai (ap-south-1). Every day at 2:30 PM IST it fetches the 51-member ECMWF forecast and decides for each field; the 5 PM re-check and 7:30 AM morning run follow.
- **Not live: WhatsApp delivery.** Our Twilio trial's WhatsApp sandbox only sends pre-approved templates, and trial accounts can't create them (Twilio errors 21654 and 20003); the Meta WhatsApp API needs business verification we couldn't finish in time. Paala still makes and stores every decision with the exact Hindi message it would send, and the dashboard shows it. Sending needs a paid Twilio account or a verified Meta business, with no code change (`MessagingProvider=twilio|meta`).

## The problem

Ground frost at flowering and pod filling damages mustard, potato and gram across Rajasthan, Punjab and Haryana nearly every winter. The cheap defence is a light irrigation before dusk: wet soil holds heat and keeps the leaves a degree or two warmer. But it costs water, diesel or electricity, and a night's labour.

Farmers get district-level cold-wave warnings that say nothing about *their* crop's stage, *their* field's chance of frost, or whether acting is worth it. A warning that cries wolf gets ignored by January.

## What Paala does differently

- **Per field, per stage.** Mustard at flowering is damaged at 3 °C at the sensor, but at −1 °C once mature. The danger temperature comes from days since sowing.
- **Honest probabilities.** It uses the 51-member ECMWF ensemble, corrected for this region's forecast bias with a calibration fitted on 2,377 station-nights. When Paala says 30%, it happened about 30% of the time.
- **Alerts only when worth it.** The cost-loss rule: alert when `P(frost) ≥ C/L`, the cost of protecting divided by the loss it prevents. A farmer who can irrigate (C/L 0.3) is told at lower risk than one who can't (0.5).
- **Silent otherwise.** No daily "low risk" spam. One alert per field per night, at most one 5 PM update, with a gap that stops flip-flopping.
- **Reachable.** Sign-up and alerts happen on WhatsApp in Hindi, with a voice note for farmers who don't read. Replying `1`/`2` and answering "Did you see frost?" next morning close the loop.

## Does it work?

We replayed every Dec–Feb night available (Feb 2024 and winter 2024-25) at 21 plains weather stations in Rajasthan, Punjab, Haryana and west UP. The forecast was the one issued the day before. Every night was judged by a calibration that had never seen that week (leave-one-week-out). A cold night = a station minimum of 4 °C or below. Stations sit in towns, and open fields run 2–4 °C colder, so that is a ground-frost night in the fields.

At C/L = 0.3, against the obvious rule "alert when the forecast minimum is below 4 °C" (all stations and both winters pooled):

| | Paala | Raw-forecast rule |
|---|---|---|
| Cold nights caught | **27%** (16 of 59) | 8% (5 of 59) |
| False-alarm ratio | 45% | 38% |
| Economic value (1 = perfect forecast, 0 = none) | **0.18** | 0.06 |
| Brier score (lower is better) | **0.019** | 0.024 |

- **Value:** Paala is worth more than the raw rule at every cost ratio from 0.05 to 0.45 (0.38 vs 0.08 at C/L 0.1). Where protection is expensive, it stays silent, while the raw rule keeps alerting and loses farmers money (−0.37 at C/L 0.9).
- **Honesty:** Brier skill over climatology is 0.20. Nights it called 20–30% turned cold 29% of the time.
- **Robustness** ([`science/output/robustness.md`](science/output/robustness.md)):
  - The backtest reproduces exactly from a fresh download of all the data.
  - Redrawing whole weeks 2,000 times, Paala's value beats the rule's in 98% of draws. The direction is well supported; the size of the lead (0.03 to 0.24 in the middle 90%) is not.
  - **The lead rests on two stations.** Paala beats the rule at 3 of 21 stations (Churu, Amritsar, Hisar), ties at 16 and trails at 2. Without Churu and Amritsar its value is 0.01 against 0.00.
  - Calibrated on Feb 2024 alone, it wins on winter 2024-25 (0.22 against 0.08). The other way round it loses slightly on Feb 2024 (−0.05 against −0.03, 11 cold nights), where both do worse than never irrigating.
  - What the gain is: at C/L 0.3, Paala amounts to alerting when the forecast is below about 4.9 °C instead of 4.0 °C. It picks that cut-off from forecast error and cost; it does not see cold nights the forecast missed.
- **Limits:**
  - 59 cold nights is a small sample, and 32 of them fell in just two weeks.
  - Station minimums are only a proxy for leaf frost.
  - Below 3 °C the plains stations had too few nights to score.

  That's why the 7:30 AM farmer question exists. Details in [`science/`](science/).

## Screenshots

**Replay of 15 Dec 2024:** the red Rawatsar field is selected, and "Why this decision" walks through its alert step by step.

![Dashboard replaying 15 Dec 2024: risk map, the selected Rawatsar field and its decision chain](docs/screenshots/replay.png)

**Does it work?** The backtest: value against the raw-forecast rule, and whether the percentages are honest.

![Backtest page with the economic-value curve, reliability diagram and results by danger temperature](docs/screenshots/backtest.png)

**Join:** the QR code opens WhatsApp with the sandbox join message typed; the sign-up questions are shown in Hindi and English.

![Join page with the WhatsApp QR code and the five sign-up steps](docs/screenshots/join.png)

**On a phone (375 px):** the same night, with the alert log as cards further down.

![The replay night on a 375 px phone screen](docs/screenshots/phone.png)

**In Hindi:** the same night with the language switch on हिंदी.

![The replay night with the dashboard in Hindi](docs/screenshots/hindi.png)

## How it works

```mermaid
flowchart LR
  F([Farmer on WhatsApp]) -- pin, crop, sowing, can irrigate? --> T[Twilio / Meta]
  T --> W[Webhook Lambda<br/>conversation state machine]
  W --> DB[(DynamoDB<br/>Farmers · Fields · Decisions)]
  S[EventBridge Scheduler<br/>2:30 PM · 5 PM · 7:30 AM IST] --> N[Notify Lambda]
  OM[Open-Meteo<br/>ECMWF 51-member ensemble] --> N
  C[calibration.json<br/>from science/backtest.py] --> N
  N <--> DB
  N --> P[Polly hi-IN voice] --> S3[(S3 voice notes)]
  N -- Hindi text + voice note --> T --> F
  DB --> A[API Lambda] --> D[Next.js dashboard<br/>Amplify · Amazon Location map]
```

1. The farmer signs up once on WhatsApp: location pin, crop, sowing date, and whether they can irrigate tonight.
2. **2:30 PM IST:**
   - The notify Lambda fetches the ensemble once per 0.25° cell.
   - For each field it works out crop stage → danger temperature → bias-corrected minimum → `P(frost)`.
   - If `P ≥ C/L`, it sends a Hindi text and a Polly voice note. A conditional write makes it one alert per field per night, so retries never double-send.
3. **5 PM:** a newer forecast. A quiet field that is now well above the line gets an `UPDATE`. An alerted field now well below gets an `ALL_CLEAR`. At most one per field.
4. The farmer replies `1` (irrigated) or `2` (couldn't). Delivery receipts track sent → delivered → read.
5. **7:30 AM:** "Did you see frost?" goes to everyone who was alerted or had at least a 10% chance. Their answers are the field truth for the next calibration.
6. The officer dashboard shows the night's map, why each field was or wasn't alerted, delivery and replies, and the backtest.

## AWS services

All in `ap-south-1` (Mumbai), one SAM template:

| Service | Used for |
|---|---|
| Lambda | Notify (Python), WhatsApp webhook (TypeScript), dashboard API (Python) |
| EventBridge Scheduler | The three daily runs, in IST |
| DynamoDB | Farmers, fields, decisions, webhook de-duplication |
| Polly | Hindi voice notes (Kajal neural) |
| S3 | Voice-note mp3s: private, presigned links, 7-day lifecycle |
| API Gateway (HTTP API) | Webhook and dashboard API |
| Amplify Hosting | The Next.js dashboard |
| Location Service | Map tiles, with an API key restricted to maps |
| Systems Manager Parameter Store | WhatsApp credentials (SecureString) |
| CloudWatch, SNS, Budgets | Error alarm and monthly budget, emailed |

Deliberately not used:

- **Step Functions:** one Lambda fetches once per grid cell, which handles hundreds of fields in under 5 minutes. A Map state is the next step at district scale.
- **Cognito:** the dashboard shows no personal data (no phone numbers, locations rounded to about 1 km), so it is public read-only.

## Run it

- **Dashboard, no AWS needed:**

  ```
  cd dashboard
  npm install
  npm run dev
  ```

  It shows tonight's forecast for 40 demo fields, plus a replay of 15 Dec 2024, the coldest night in the archive.
- **Backend:** see [`backend/README.md`](backend/README.md) (`sam build && sam deploy --guided`, then configure WhatsApp and seed the demo fields).
- **Science:**

  ```
  cd science
  python backtest.py
  ```

  This re-runs the backtest and rewrites the calibration the Lambda ships with.

## Demo (3 minutes)

Steps 2 and 3 need WhatsApp delivery, which isn't live on our accounts (see [What's live](#whats-live)). Without it, show the Hindi message and voice note from the "Why this decision" panel and `voice_sample.py`, and the Lambda's live decision in the dashboard.

1. **The problem** (20 s): a frost night at flowering, and the irrigation decision a farmer makes at dusk.
2. **Sign-up on a phone** (40 s): pin → `1` mustard → `60` days → `1` can irrigate. Paala confirms the field and promises silence on safe nights.
3. **The 2:30 PM run** (40 s):
   - Invoke the notify Lambda with `{"sendQuiet": true}`. The phone gets tonight's real decision for its field, even on a quiet night.
   - Play the alert voice note, rendered with `python backend/scripts/voice_sample.py`.
   - Reply `1`.
4. **Dashboard** (50 s):
   - The **Replay: 15 Dec 2024** night.
   - Click the red field, then walk the "Why this decision" chain: stage → 3 °C → 3.7 °C forecast → 32% → above 30% → alert.
   - Then a neighbour at the same 32% who can't irrigate stays silent but is flagged **Watch**.
5. **Does it work?** (30 s): the value curve, and the silence where the raw rule loses money.

## Repo layout

| Folder | What | Owner |
|---|---|---|
| [`backend/`](backend/) | AWS SAM: notify, webhook and API Lambdas, DynamoDB, Polly, schedules | Krishnarjun ([@ka-mukherjee](https://github.com/ka-mukherjee)) |
| [`dashboard/`](dashboard/) | Next.js officer dashboard on Amplify | Chandan ([@chandankr205](https://github.com/chandankr205)) |
| [`science/`](science/) | Station and forecast data, calibration, backtest (Python) | Satya ([@SATYA-png400](https://github.com/SATYA-png400)) |
| [`docs/`](docs/) | Shared contracts: tables, decision item, API | Everyone |

## Team workflow

- Everyone commits **from their own GitHub account**. Don't commit on someone else's behalf.
- Small pull requests into `main`, each reviewed by another teammate.
- No secrets in Git. Keep tokens in Parameter Store or Secrets Manager, and local values in an untracked `.env`.

## Credits and licences

- Forecast data: [Open-Meteo](https://open-meteo.com/) (ECMWF IFS ensemble and Previous Runs API, CC BY 4.0)
- Station observations: NOAA GSOD via the [Registry of Open Data on AWS](https://registry.opendata.aws/noaa-gsod/)
- Map: Amazon Location Service; OpenFreeMap / © OpenStreetMap contributors when no key is set
- AI coding tools used: Claude Code (listed as the rules require)

## Who built what

- Krishnarjun Mukherjee ([@ka-mukherjee](https://github.com/ka-mukherjee)): AWS backend (SAM stack, notify / webhook / API Lambdas, schedules, Polly voice notes, Twilio and Meta WhatsApp providers), the station backtest and forecast calibration, the first dashboard (risk map, decision explainer, backtest page), deployment to AWS and Amplify, README (built with Claude Code).
- Chandan Kumar ([@chandankr205](https://github.com/chandankr205)): Join page with WhatsApp QR code, phone layout, Hindi / English switch, screenshots (built with Claude Code).
- Satya ([@SATYA-png400](https://github.com/SATYA-png400)): reproduced the backtest from a fresh download, robustness checks (season split, week bootstrap, per station), published sources for the crop danger temperatures (built with Claude Code).
