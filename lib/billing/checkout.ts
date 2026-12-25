/**
 * The one place a checkout provider plugs in. None is chosen yet: Whop and
 * Paddle are both open (`docs/DECISIONS.md`, 2026-12-21). To add one, write
 * an adapter that implements `CheckoutProvider` and return it below. The
 * upgrade screen and the webhook route need no other change.
 *
 * Before checkout opens, also:
 * - cancel the subscription at the provider when an account is deleted, as
 *   deleting removes its `paid_access` rows while the card would still be charged;
 * - raise `TAILORING_LIMIT.appMax` in `lib/ai/tailoring.ts`, sized today for
 *   a few listed addresses;
 * - check that the privacy page says what the provider receives (it names Paddle,
 *   2026-12-25).
 */

import type { CheckoutEvent } from "./access";
import type { PlanKey } from "./plans";

export type CheckoutRequest = {
  userId: string;
  email: string;
  plan: PlanKey;
};

export interface CheckoutProvider {
  readonly name: string;
  /**
   * The provider's page where this person pays for `plan`. The user id must
   * come back in the webhook, so the payment opens the right account.
   */
  checkoutUrl(request: CheckoutRequest): Promise<string>;
  /**
   * Checks the webhook's signature, then reads it. Null for a webhook that is
   * not genuine, or not about a subscription.
   */
  readWebhook(request: Request): Promise<CheckoutEvent | null>;
}

/** Null while no provider is set up, and the upgrade screen says so. */
export function checkoutProvider(): CheckoutProvider | null {
  return null;
}
