import { applyCheckoutEvent, CheckoutOwnerError } from "@/lib/billing/access";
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
    if (error instanceof CheckoutOwnerError) {
      // Kept, so the payment can be matched by hand from the provider's records.
      log.error("checkout event for another account", { provider: provider.name });
      return new Response(null, { status: 409 });
    }
    const name = error instanceof Error ? error.name : "unknown";
    log.error("checkout event not saved", { provider: provider.name, errorName: name });
    // The provider sends it again.
    return new Response(null, { status: 500 });
  }
}
