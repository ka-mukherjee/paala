# Paala (पाला)

**The frost call that comes before sunset.**

Before sunset, Paala tells a rabi farmer whether their field needs a light evening irrigation tonight to survive ground frost. The answer arrives as a Hindi text and voice note on WhatsApp, and only when protecting the crop is worth the cost. On every other night it stays silent.

Built for **Winter Hacks 2026: Deploy Or Die** (Dec 17–20, 2026). All work in this repo was started after the event opened at 8 AM IST, Dec 17.

## How it works

1. The farmer registers once on WhatsApp: location pin, crop, sowing date, and whether they can irrigate.
2. At 2:30 PM IST, a scheduled run fetches ensemble forecasts once per 0.25° grid cell.
3. For each field: crop stage → danger temperature → calibrated frost probability.
4. Cost-loss rule: alert only when `P(frost) ≥ C / L`.
5. One alert per field per night (DynamoDB conditional write), Hindi text plus Polly voice note.
6. At 5 PM, a re-check sends at most one update or all-clear, with hysteresis.
7. At 7:30 AM: "Did you see frost?" The replies feed recalibration.

## Repo layout

| Folder | What | Owner |
|---|---|---|
| [`backend/`](backend/) | AWS SAM: Step Functions, Lambdas, DynamoDB, WhatsApp webhook | Krishnarjun ([@ka-mukherjee](https://github.com/ka-mukherjee)) |
| [`dashboard/`](dashboard/) | Next.js officer dashboard on Amplify | Chandan ([@chandankr205](https://github.com/chandankr205)) |
| [`science/`](science/) | Forecast client, stage thresholds, calibration, backtest (Python) | Satya ([@SATYA-png400](https://github.com/SATYA-png400)) |
| [`docs/`](docs/) | Shared JSON contracts, architecture notes | Everyone |

## AWS services

EventBridge Scheduler · Step Functions · Lambda · DynamoDB · S3 · Polly · API Gateway · Amplify Hosting · Cognito · Location Service · CloudWatch · Parameter Store · Budgets. Region: `ap-south-1` (Mumbai).

## Team workflow

- Everyone commits **from their own GitHub account**. Don't commit on someone else's behalf.
- Small pull requests into `main`, each reviewed by another teammate.
- No secrets in Git. Keep tokens in Parameter Store or Secrets Manager, and local values in an untracked `.env`.

## Credits and licences

- Forecast data: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0)
- Station observations: NOAA GSOD via the [Registry of Open Data on AWS](https://registry.opendata.aws/noaa-gsod/)
- AI coding tools used: Claude Code (listed as the rules require)

## Who built what

_Filled in with links to each person's PRs before submission._
