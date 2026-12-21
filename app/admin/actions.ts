"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/access";
import { grantAccess, revokeAccess } from "@/lib/billing/access";
import { db } from "@/lib/db/client";
import { log } from "@/lib/log";

export type AdminState = { message?: string; error?: string };

const LENGTHS = { "1": 1, "3": 3, none: null } as const;

const changeSchema = z.discriminatedUnion("intent", [
  z.object({
    intent: z.literal("grant"),
    userId: z.string().min(1).max(64),
    length: z.enum(["1", "3", "none"]),
  }),
  z.object({ intent: z.literal("revoke"), userId: z.string().min(1).max(64) }),
]);

type Change = z.infer<typeof changeSchema>;

async function apply(change: Change, admin: string): Promise<AdminState> {
  const user = await db.user.findUnique({
    where: { id: change.userId },
    select: { email: true, emailVerified: true },
  });
  if (!user) return { error: "That account no longer exists." };

  if (change.intent === "revoke") {
    const ended = await revokeAccess({ userId: change.userId, by: admin });
    return ended > 0
      ? { message: `Ended the paid plan given to ${user.email} by hand.` }
      : { error: `${user.email} has no paid plan given by hand.` };
  }

  // The plan would do nothing: an unverified address never has it.
  if (!user.emailVerified) {
    return { error: `${user.email} hasn't verified their address, so the plan wouldn't work.` };
  }
  const months = LENGTHS[change.length];
  await grantAccess({ userId: change.userId, months, by: admin });
  const length =
    months === null ? "with no end" : `for ${months} ${months === 1 ? "month" : "months"}`;
  return { message: `Gave ${user.email} the paid plan ${length}.` };
}

/** One action for both buttons, so a person's row shows one outcome. */
export async function changeAccessAction(
  _previous: AdminState,
  formData: FormData,
): Promise<AdminState> {
  // Checked on every call: an action can be called without the page.
  const admin = await requireAdmin();
  const parsed = changeSchema.safeParse({
    intent: formData.get("intent"),
    userId: formData.get("userId"),
    length: formData.get("length") ?? undefined,
  });
  if (!parsed.success) return { error: "Reload the page and try again." };

  let state: AdminState;
  try {
    state = await apply(parsed.data, admin.email);
  } catch (error) {
    const name = error instanceof Error ? error.name : "unknown";
    log.error("paid access not changed", { userId: parsed.data.userId, errorName: name });
    return { error: "We couldn't save that. Nothing changed. Try again." };
  }
  // Outside the try: once saved, nothing here may say it wasn't.
  revalidatePath("/admin");
  return state;
}
