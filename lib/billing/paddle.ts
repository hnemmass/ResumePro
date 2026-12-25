/**
 * Paddle as the checkout provider. Paddle is the reseller and Merchant of
 * Record (`docs/DECISIONS.md`, 2026-12-25). Checkout is Paddle.js's overlay on
 * /upgrade; Paddle reports subscriptions to /api/billing/webhook.
 *
 * The Paddle account is shared with Billing Watchdog, so its webhooks reach
 * here too. Only subscriptions whose custom data says `app: "resumepro"` and
 * whose price is one of ours are read; every other event is answered and left.
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { CheckoutEvent } from "./access";
import type { CheckoutProvider, CheckoutRequest, WebhookResult } from "./checkout";
import { type PlanKey, PLAN_KEYS } from "./plans";

/** Marks our subscriptions apart from Billing Watchdog's on the same account. */
export const APP_TAG = "resumepro";

/** The live prices made in Paddle on 2026-12-25. Not secrets. */
const LIVE_PRICES: Record<PlanKey, string> = {
  monthly: "pri_01mapndt8ztnyg5z0rj20fb38w",
  quarterly: "pri_01mapngknachha7248yp720bkd",
};

/** How old a signed webhook may be. Paddle's own examples allow 5 seconds. */
const SIGNATURE_TOLERANCE_S = 5 * 60;

export type PaddleConfig = {
  environment: "sandbox" | "production";
  clientToken: string;
  apiKey: string;
  webhookSecret: string;
  prices: Record<PlanKey, string>;
};

type PaddleEnv = {
  PADDLE_ENV?: "sandbox" | "production";
  PADDLE_CLIENT_TOKEN?: string;
  PADDLE_API_KEY?: string;
  PADDLE_WEBHOOK_SECRET?: string;
  PADDLE_PRICE_MONTHLY?: string;
  PADDLE_PRICE_QUARTERLY?: string;
};

/** Null until every Paddle setting is there, so checkout never half opens. */
export function paddleConfig(env: PaddleEnv): PaddleConfig | null {
  const environment = env.PADDLE_ENV;
  const { PADDLE_CLIENT_TOKEN: clientToken, PADDLE_API_KEY: apiKey } = env;
  const webhookSecret = env.PADDLE_WEBHOOK_SECRET;
  if (!environment || !clientToken || !apiKey || !webhookSecret) return null;
  const live = environment === "production";
  const monthly = env.PADDLE_PRICE_MONTHLY ?? (live ? LIVE_PRICES.monthly : undefined);
  const quarterly = env.PADDLE_PRICE_QUARTERLY ?? (live ? LIVE_PRICES.quarterly : undefined);
  if (!monthly || !quarterly) return null;
  return { environment, clientToken, apiKey, webhookSecret, prices: { monthly, quarterly } };
}

/**
 * Checks Paddle's `ts=…;h1=…` header against the raw body: HMAC-SHA256 of
 * `ts:body` with the destination's secret. Any one `h1` may match, as Paddle
 * sends two while a secret is being rotated.
 */
export function signatureValid(
  header: string | null,
  rawBody: string,
  secret: string,
  nowMs = Date.now(),
): boolean {
  if (!header) return false;
  const parts = header.split(";").map((part) => part.trim().split("="));
  const ts = parts.find(([key]) => key === "ts")?.[1];
  const signatures = parts.filter(([key]) => key === "h1").map(([, value]) => value ?? "");
  if (!ts || !/^\d+$/.test(ts) || signatures.length === 0) return false;
  if (Math.abs(nowMs / 1000 - Number(ts)) > SIGNATURE_TOLERANCE_S) return false;

  const expected = createHmac("sha256", secret).update(`${ts}:${rawBody}`).digest();
  return signatures.some((signature) => {
    if (!/^[0-9a-f]+$/i.test(signature)) return false;
    const given = Buffer.from(signature, "hex");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

const period = z.object({ starts_at: z.iso.datetime({ offset: true }), ends_at: z.iso.datetime({ offset: true }) });

const subscriptionEvent = z.object({
  event_type: z.string(),
  occurred_at: z.iso.datetime({ offset: true }),
  data: z.object({
    id: z.string().min(1),
    status: z.enum(["active", "trialing", "past_due", "paused", "canceled"]),
    custom_data: z.record(z.string(), z.unknown()).nullish(),
    items: z.array(z.object({ price: z.object({ id: z.string() }) })),
    current_billing_period: period.nullish(),
    paused_at: z.iso.datetime({ offset: true }).nullish(),
  }),
});

/**
 * Reads one verified webhook body. "ignored" for anything that is not about a
 * ResumePro subscription, or that changes nothing.
 */
export function eventFromPaddle(
  body: unknown,
  prices: Record<PlanKey, string>,
): CheckoutEvent | "ignored" {
  const type = (body as { event_type?: unknown } | null)?.event_type;
  if (typeof type !== "string" || !type.startsWith("subscription.")) return "ignored";
  const parsed = subscriptionEvent.safeParse(body);
  if (!parsed.success) return "ignored";
  const { data, occurred_at } = parsed.data;

  const userId = data.custom_data?.user_id;
  if (data.custom_data?.app !== APP_TAG || typeof userId !== "string") return "ignored";
  const priceIds = data.items.map(({ price }) => price.id);
  const plan = PLAN_KEYS.find((key) => priceIds.includes(prices[key]));
  if (!plan) return "ignored";

  const occurredAt = new Date(occurred_at);
  const base = { providerRef: data.id, userId, plan, occurredAt };
  switch (data.status) {
    case "active":
    case "trialing":
      if (!data.current_billing_period) return "ignored";
      return { ...base, endsAt: new Date(data.current_billing_period.ends_at), ended: false };
    case "past_due":
      // Paddle is retrying the renewal. Access already runs to the end of the
      // period paid for; a payment that lands moves it on.
      return "ignored";
    case "paused":
      return { ...base, endsAt: new Date(data.paused_at ?? occurred_at), ended: false };
    case "canceled":
      return { ...base, endsAt: occurredAt, ended: true };
  }
}

function apiBase(environment: PaddleConfig["environment"]): string {
  return environment === "production"
    ? "https://api.paddle.com"
    : "https://sandbox-api.paddle.com";
}

export function paddleProvider(config: PaddleConfig): CheckoutProvider {
  const api = (path: string, init: RequestInit = {}) =>
    fetch(`${apiBase(config.environment)}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
        ...init.headers,
      },
      signal: AbortSignal.timeout(15_000),
    });

  return {
    name: "paddle",
    client: { environment: config.environment, token: config.clientToken },

    session({ userId, email, plan }: CheckoutRequest) {
      return {
        priceId: config.prices[plan],
        email,
        customData: { app: APP_TAG, user_id: userId },
      };
    },

    async readWebhook(request: Request): Promise<WebhookResult> {
      const raw = await request.text();
      if (!signatureValid(request.headers.get("paddle-signature"), raw, config.webhookSecret)) {
        return null;
      }
      return eventFromPaddle(JSON.parse(raw), config.prices);
    },

    async cancel(providerRef: string) {
      const path = `/subscriptions/${encodeURIComponent(providerRef)}`;
      const response = await api(`${path}/cancel`, {
        method: "POST",
        body: JSON.stringify({ effective_from: "immediately" }),
      });
      if (response.ok) return;
      // Already cancelled counts as done.
      const current = await api(path);
      const status = current.ok
        ? ((await current.json()) as { data?: { status?: string } }).data?.status
        : undefined;
      if (status !== "canceled") {
        throw new Error(`Paddle refused the cancel (${response.status})`);
      }
    },
  };
}
