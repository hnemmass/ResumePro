"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { checkoutProvider } from "@/lib/billing/checkout";
import { hasPaidPlan } from "@/lib/billing/paid";
import { isPlanKey } from "@/lib/billing/plans";
import { log } from "@/lib/log";

export type CheckoutState = { error?: string };

export async function startCheckout(
  _previous: CheckoutState,
  formData: FormData,
): Promise<CheckoutState> {
  // Who pays comes from the session, never from the form.
  const user = await requireUser();
  const plan = formData.get("plan");
  if (!isPlanKey(plan)) return { error: "Choose 1 month or 3 months." };
  if (await hasPaidPlan(user)) return { error: "You already have the paid plan." };

  const provider = checkoutProvider();
  if (!provider) return { error: "Checkout isn't open yet." };

  let url: string;
  try {
    url = await provider.checkoutUrl({ userId: user.id, email: user.email, plan });
  } catch (error) {
    const name = error instanceof Error ? error.name : "unknown";
    log.error("checkout not started", { userId: user.id, errorName: name });
    return { error: "We couldn't open checkout. Nothing was charged. Try again." };
  }
  // Outside the try: a redirect works by throwing.
  redirect(url);
}
