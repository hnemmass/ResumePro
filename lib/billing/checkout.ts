/**
 * The one place a checkout provider plugs in. Paddle is the provider
 * (`docs/DECISIONS.md`, 2026-12-25); it opens once every Paddle setting is in
 * the environment (`docs/paddle.md`). The upgrade screen, the webhook route
 * and account deletion only use this interface.
 *
 * Still to do once people pay:
 * - raise `TAILORING_LIMIT.appMax` in `lib/ai/tailoring.ts`, sized today for
 *   a few listed addresses. It caps what tailoring costs in a day, so it
 *   changes with Hamza's yes.
 */

import { parseEnv } from "@/lib/env";
import type { CheckoutEvent } from "./access";
import { paddleConfig, paddleProvider } from "./paddle";
import type { PlanKey } from "./plans";

export type CheckoutRequest = {
  userId: string;
  email: string;
  plan: PlanKey;
};

/** What the browser needs to open the provider's checkout for one person. */
export type CheckoutSession = {
  priceId: string;
  /** Filled in for them; Paddle's receipt goes there. */
  email: string;
  /** Comes back in every webhook about the subscription, so the right account opens. */
  customData: Record<string, string>;
};

/** Public settings for the provider's script in the browser. */
export type CheckoutClient = {
  environment: "sandbox" | "production";
  token: string;
};

/**
 * A verified event about one of our subscriptions; "ignored" for a genuine
 * webhook about anything else; null for one that is not genuine.
 */
export type WebhookResult = CheckoutEvent | "ignored" | null;

export interface CheckoutProvider {
  readonly name: string;
  readonly client: CheckoutClient;
  session(request: CheckoutRequest): CheckoutSession;
  /** Checks the webhook's signature, then reads it. */
  readWebhook(request: Request): Promise<WebhookResult>;
  /** Stops a subscription at once, so nothing more is charged. */
  cancel(providerRef: string): Promise<void>;
}

/** Null while Paddle isn't set up, and the upgrade screen says so. */
export function checkoutProvider(): CheckoutProvider | null {
  const config = paddleConfig(parseEnv(process.env));
  return config ? paddleProvider(config) : null;
}
