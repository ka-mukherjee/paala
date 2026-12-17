# backend

Owner: Krishnarjun (@ka-mukherjee)

AWS SAM app in `ap-south-1`:

- Step Functions state machine: Fetch → Score → Decide → Notify, as a Map over grid cells
- Lambdas: Python for fetching and scoring, TypeScript for the WhatsApp webhook and dashboard API
- DynamoDB tables: Farmers, Fields, Forecasts, Decisions
- EventBridge Scheduler: 2:30 PM, 5 PM and 7:30 AM IST

Day-1 goal (Gate 1, 21:00): an AWS-sent, forecast-based WhatsApp message reaches a teammate's phone.

## WhatsApp provider

`MESSAGING_PROVIDER` (SAM parameter `MessagingProvider`) picks the sender. The default is `twilio`, because Meta restricts our test number until the business is verified.

Twilio WhatsApp sandbox setup:

1. In the Twilio Console, open Messaging → Overview → Try WhatsApp. From the demo phone, send the `join <code>` message shown there to the sandbox number. On a free trial, the sandbox number is specific to the account, the phone must be a verified tester, and only one recipient can be active at a time.
2. Test from a laptop, no AWS needed: `python scripts/send_test_whatsapp.py`.
3. Store settings in Parameter Store: `python scripts/configure_whatsapp.py twilio`.
4. After `sam deploy`, paste the `WebhookUrl` output into the sandbox settings as both "When a message comes in" and "Status callback URL" (POST). The webhook checks Twilio's signature against this exact URL.

Sandbox limits: recipients must re-send the join message after a few days, and free-form messages only reach a phone within 24 hours of its last message to the sandbox. Have demo phones message the sandbox before an alert run.
