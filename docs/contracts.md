# Shared contracts (draft, agree before building)

This is a draft based on the game plan. Change it together in a PR, so the dashboard can build against mocks while the backend is in progress.

## DynamoDB tables

| Table | Keys | Main attributes |
|---|---|---|
| Farmers | PK `farmerId` | `phone`, `language`, `consentAt`, `channel` |
| Fields | PK `farmerId`, SK `fieldId`; GSI `byCell` on `cellId` | `lat`, `lon`, `cellId`, `crop`, `sowingDate`, `canIrrigate`, `costRatio` |
| Forecasts | PK `cellId`, SK `runTime#model`; TTL 14 days | `tminMean`, `tminSpread`, `membersBelow`, `s3Key` |
| Decisions | PK `fieldId`, SK `nightDate`; GSI `byNight` on `nightDate` | see below |

## Decision item (example)

```json
{
  "fieldId": "f_0001",
  "nightDate": "2026-12-17",
  "cellId": "29.50_74.25",
  "crop": "mustard",
  "stage": "flowering",
  "threshold": 2.0,
  "tminForecast": 1.4,
  "pFrost": 0.70,
  "membersBelow": 34,
  "membersTotal": 51,
  "costRatio": 0.25,
  "action": "ALERT",
  "sentAt": "2026-12-17T16:02:11+05:30",
  "messageId": "wamid.XXXX",
  "delivery": "delivered",
  "reply": "1",
  "morningFrost": null
}
```

`action` is one of `ALERT`, `QUIET`, `UPDATE` or `ALL_CLEAR`.
