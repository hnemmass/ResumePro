# Paddle checkout

ResumePro sells its paid plan through Paddle, the reseller and Merchant of Record. The Paddle
account is Hamza's live account, shared with Billing Watchdog.

## How it works

1. `/upgrade`: the person picks 1 month or 3 months and presses **Continue to checkout**. The
   server checks who they are and that they don't already pay, then the page opens Paddle.js's
   overlay checkout with the plan's price, their sign-in email, and custom data
   `{ app: "resumepro", user_id }`.
2. Paddle copies the custom data to the subscription and sends `subscription.*` webhooks to
   `https://resumepro.dev/api/billing/webhook`. `lib/billing/paddle.ts` checks the
   `Paddle-Signature` header, then writes one `paid_access` row per subscription:
   - active: paid to the end of the current billing period, so each renewal moves the date on;
   - past due (Paddle retrying a card): unchanged, so access lasts to the end of what was paid;
   - paused: ends when it paused, opens again on resume;
   - cancelled: ends. Cancelling in Paddle stops the next renewal, so the plan runs to the end
     of the paid period and is cancelled then.
   An older event sent late never undoes a newer one (`providerEventAt`).
3. After paying, Paddle returns to `/upgrade?paid=1`, which says the plan is opening until the
   webhook lands.
4. Deleting an account cancels its subscription at once through Paddle's API first. If that
   fails, nothing is deleted.

Billing Watchdog's subscriptions reach this webhook too. Anything without
`app: "resumepro"` or without a ResumePro price is answered with 200 and left alone.

## Settings (`deploy/app.env`)

Checkout stays closed ("Checkout opens soon") until the first four are set.

| Name | What | Secret |
|---|---|---|
| `PADDLE_ENV` | `production` (or `sandbox` for tests) | no |
| `PADDLE_CLIENT_TOKEN` | Client-side token, starts `live_` | no, shown in the browser |
| `PADDLE_API_KEY` | API key with subscription read and write | yes |
| `PADDLE_WEBHOOK_SECRET` | The webhook destination's secret key | yes |
| `PADDLE_PRICE_MONTHLY`, `PADDLE_PRICE_QUARTERLY` | Only to override the live prices below; required on the sandbox | no |

Live product `pro_01mapn9hdemqf0sgxpgykgf9za`; prices `pri_01mapndt8ztnyg5z0rj20fb38w`
(1 month, $12) and `pri_01mapngknachha7248yp720bkd` (3 months, $29).

## Set up in the Paddle dashboard [Hamza]

Secrets are made in Paddle and typed into `deploy/app.env` on the server, never into a chat.

1. **Developer tools → Authentication → API keys → New API key.** Name `ResumePro server`,
   permissions: subscriptions read and write. Copy it into `PADDLE_API_KEY`.
2. **Developer tools → Authentication → Client-side tokens → New client-side token.** Name
   `ResumePro web`. Copy it into `PADDLE_CLIENT_TOKEN`.
3. **Developer tools → Notifications → New destination.** URL
   `https://resumepro.dev/api/billing/webhook`, type webhook, events:
   `subscription.created`, `subscription.updated`, `subscription.activated`,
   `subscription.canceled`, `subscription.past_due`, `subscription.paused`,
   `subscription.resumed`, `subscription.trialing`. Save, open it, and copy its secret key
   into `PADDLE_WEBHOOK_SECRET`.
4. Set `PADDLE_ENV=production`, then deploy:
   `cd /opt/resumepro && git pull --ff-only && deploy/scripts/deploy.sh`.

Refunds: refund in Paddle, then cancel the subscription there "immediately" so access ends too.
