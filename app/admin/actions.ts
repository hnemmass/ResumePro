"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/access";
import { grantAccess, revokeAccess } from "@/lib/billing/access";
import { db } from "@/lib/db/client";
import { log } from "@/lib/log";

export type AdminState = { message?: string; error?: string };

const LENGTHS = { "1": 1, "3": 3, none: null } as const;

const grantSchema = z.object({
  userId: z.string().min(1).max(64),
  length: z.enum(["1", "3", "none"]),
});

const revokeSchema = z.object({ userId: z.string().min(1).max(64) });

async function emailOf(userId: string): Promise<string | null> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { email: true } });
  return user?.email ?? null;
}

export async function grantAccessAction(
  _previous: AdminState,
  formData: FormData,
): Promise<AdminState> {
  // Checked on every call: an action can be called without the page.
  const admin = await requireAdmin();
  const parsed = grantSchema.safeParse({
    userId: formData.get("userId"),
    length: formData.get("length"),
  });
  if (!parsed.success) return { error: "Choose how long, then try again." };

  try {
    const email = await emailOf(parsed.data.userId);
    if (!email) return { error: "That account no longer exists." };
    const months = LENGTHS[parsed.data.length];
    await grantAccess({ userId: parsed.data.userId, months, by: admin.email });
    revalidatePath("/admin");
    const length = months === null ? "with no end" : `for ${months} ${months === 1 ? "month" : "months"}`;
    return { message: `Gave ${email} the paid plan ${length}.` };
  } catch (error) {
    const name = error instanceof Error ? error.name : "unknown";
    log.error("paid access not granted", { userId: parsed.data.userId, errorName: name });
    return { error: "We couldn't save that. Nothing changed. Try again." };
  }
}

export async function revokeAccessAction(
  _previous: AdminState,
  formData: FormData,
): Promise<AdminState> {
  const admin = await requireAdmin();
  const parsed = revokeSchema.safeParse({ userId: formData.get("userId") });
  if (!parsed.success) return { error: "Reload the page and try again." };

  try {
    const email = await emailOf(parsed.data.userId);
    if (!email) return { error: "That account no longer exists." };
    const ended = await revokeAccess({ userId: parsed.data.userId, by: admin.email });
    revalidatePath("/admin");
    return ended > 0
      ? { message: `Ended the paid plan given to ${email} by hand.` }
      : { error: `${email} has no paid plan given by hand.` };
  } catch (error) {
    const name = error instanceof Error ? error.name : "unknown";
    log.error("paid access not revoked", { userId: parsed.data.userId, errorName: name });
    return { error: "We couldn't save that. Nothing changed. Try again." };
  }
}
