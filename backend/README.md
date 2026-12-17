# backend

Owner: Krishnarjun (@ka-mukherjee)

AWS SAM app in `ap-south-1`:

- Step Functions state machine: Fetch → Score → Decide → Notify, as a Map over grid cells
- Lambdas: Python for fetching and scoring, TypeScript for the WhatsApp webhook and dashboard API
- DynamoDB tables: Farmers, Fields, Forecasts, Decisions
- EventBridge Scheduler: 2:30 PM, 5 PM and 7:30 AM IST

Day-1 goal (Gate 1, 21:00): an AWS-sent, forecast-based WhatsApp message reaches a teammate's phone.
