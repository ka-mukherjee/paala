# dashboard

Owner: Chandan (@chandankr205)

The officer dashboard: Next.js 15, React 19, TypeScript, Tailwind 4 and MapLibre, hosted on AWS Amplify.

- **Tonight** (`/`):
  - Summary tiles.
  - A risk map of every field (Amazon Location tiles, or OpenFreeMap without a key).
  - A "Why this decision" panel that replays the Lambda's reasoning step by step: crop stage → danger temperature → ensemble → bias correction → calibrated probability → cost-loss rule → the exact Hindi message.
  - An alert log showing delivery, voice note, the farmer's reply and the next-morning frost report.
  - With the API configured, a "last 14 nights" table.
- **Does it work?** (`/backtest`): the science results from `data/backtest.json` (written by `science/backtest.py`): headline tiles, the economic-value curve against the raw-forecast rule, a reliability diagram, results by danger temperature, method and limits.
- **Join** (`/join`): a QR code that opens WhatsApp with the join message already typed, and the sign-up steps in Hindi and English side by side.
- **हिंदी / English:** the switch in the nav changes every page. The choice is kept in the `lang` cookie; English is the default.

## Run locally

```
cd dashboard
npm install
npm run dev     # http://localhost:3000
```

No AWS needed. Without `NEXT_PUBLIC_API_URL` the page offers two nights that ship in `data/`:

| View | File | Made by |
|---|---|---|
| Tonight's forecast | `data/decisions.preview.json` | `python backend/scripts/preview_tonight.py`: 40 demo fields scored with the live 51-member ECMWF ensemble |
| Replay: 15 Dec 2024 | `data/decisions.replay.json` | `python backend/scripts/preview_tonight.py --replay 2024-12-15`: the coldest night in the forecast archive, scored from the forecast issued the day before |

Both run the real `score_field` from `backend/src/notify/app.py`, so the numbers are what the Lambda would decide. Nothing is sent.

## Configuration

Copy `.env.example` to `.env.local`:

- `NEXT_PUBLIC_API_URL`: the stack's `ApiUrl` output. Adds the **Live** view (`GET /decisions?night=`) and the night history (`GET /summary`).
- `NEXT_PUBLIC_LOCATION_KEY`: the Amazon Location API key the stack creates (`MapKeyName` output). It is restricted to map tiles, so it can sit in the browser.
- `NEXT_PUBLIC_WHATSAPP_NUMBER` and `NEXT_PUBLIC_WHATSAPP_JOIN_CODE`: where `/join` sends farmers. They default to the team's Twilio sandbox (`+1 737 250 8034`, `join twilio-trial`), which are not secrets.

## Deploy (Amplify Hosting)

`amplify.yml` at the repo root builds this folder (`appRoot: dashboard`). In the Amplify console: connect the repo, select the branch, add the variables above, deploy.

## Why there's no login

The API returns no phone numbers or farmer IDs, and it rounds field locations to about 1 km. Nothing on the dashboard identifies a farmer, so it is public read-only, and we spent the time on the science instead of Cognito. If officers later need to act on named farmers, put Cognito in front of the API and the Amplify app.

## Files

- `app/page.tsx`: picks the view and loads data on the server.
- `app/backtest/page.tsx`: backtest page.
- `app/join/page.tsx`: Join page; the QR code is an SVG made on the server by `qrcode`. `lib/whatsapp.ts` holds the number and join code.
- `lib/i18n.ts`: every UI label in English and Hindi. `lib/lang.ts` reads the `lang` cookie on the server; `components/LangToggle.tsx` sets it.
- `components/Dashboard.tsx`: tiles + map + why panel + log, sharing the selected field.
- `components/FieldMap.tsx`: MapLibre, client-only; higher risk draws on top.
- `components/WhyPanel.tsx`: the decision chain. `lib/messages.ts` mirrors the Hindi texts in the notify Lambda.
- `components/RiskBadge.tsx`:
  - **Protect**: the cost-loss rule says alert.
  - **Watch**: within 15 points of the line, so the 5 PM re-check could flip it, or at least a 20% chance anyway.
  - **Low**: everything else.
- `components/charts/`: value curve and reliability diagram, plain SVG with hover tooltips and a table view.
