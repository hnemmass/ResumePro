import {
  applyCheckoutEvent,
  CheckoutOwnerError,
  CheckoutUserGoneError,
} from "@/lib/billing/access";
import { checkoutProvider } from "@/lib/billing/checkout";
import { log } from "@/lib/log";

/**
 * Where the checkout provider reports payments, renewals and refunds. The
 * provider's adapter checks the signature; nothing here trusts the body.
 */
export async function POST(request: Request): Promise<Response> {
  const provider = checkoutProvider();
  if (!provider) return new Response(null, { status: 404 });

  const event = await provider.readWebhook(request).catch(() => null);
  if (!event) return new Response(null, { status: 400 });

  try {
    await applyCheckoutEvent(event);
    return new Response(null, { status: 200 });
  } catch (error) {
    if (error instanceof CheckoutOwnerError || error instanceof CheckoutUserGoneError) {
      // Sending it again changes nothing, so it is answered and logged, for the
      // payment to be matched by hand in the provider's records.
      log.error("checkout event not matched to an account", {
        provider: provider.name,
        reason: error.name,
        providerRef: event.providerRef,
        userId: event.userId,
      });
      return new Response(null, { status: 200 });
    }
    const name = error instanceof Error ? error.name : "unknown";
    log.error("checkout event not saved", { provider: provider.name, errorName: name });
    // The provider sends it again.
    return new Response(null, { status: 500 });
  }
}
