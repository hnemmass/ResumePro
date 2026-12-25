import { db } from "@/lib/db/client";
import { requireId } from "@/lib/db/require-id";
import { checkoutProvider } from "./checkout";

/**
 * Stops every subscription this person pays through checkout, at once, so
 * deleting the account never leaves a card being charged. Throws if any one
 * can't be stopped; the account is then kept, to be tried again.
 */
export async function stopSubscriptions(userId: string): Promise<void> {
  const rows = await db.paidAccess.findMany({
    where: {
      userId: requireId("userId", userId),
      source: "CHECKOUT",
      revokedAt: null,
      providerRef: { not: null },
    },
    select: { providerRef: true },
  });
  if (rows.length === 0) return;
  const provider = checkoutProvider();
  if (!provider) throw new Error("No checkout provider to cancel with");
  for (const { providerRef } of rows) await provider.cancel(providerRef!);
}
