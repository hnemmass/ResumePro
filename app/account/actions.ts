"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { requireUser } from "@/lib/auth/require-user";
import { stopSubscriptions } from "@/lib/billing/cancel";
import { deleteUser } from "@/lib/db/account";
import { log } from "@/lib/log";

export type DeleteAccountState = { error?: string };

export async function signOut(): Promise<void> {
  await auth.api.signOut({ headers: await headers() });
  redirect("/sign-in");
}

export async function deleteAccount(
  _previous: DeleteAccountState,
  formData: FormData,
): Promise<DeleteAccountState> {
  // The id comes from the session, never from the form.
  const user = await requireUser();
  if (formData.get("confirmation") !== "DELETE") {
    return { error: "Type DELETE to confirm." };
  }

  try {
    await stopSubscriptions(user.id);
  } catch (error) {
    const name = error instanceof Error ? error.name : "unknown";
    log.error("subscription not stopped before deletion", { userId: user.id, errorName: name });
    return {
      error: "We couldn't stop your paid plan, so nothing was removed. Try again.",
    };
  }

  try {
    await deleteUser(user.id);
  } catch (error) {
    log.error("account deletion failed", { userId: user.id, error });
    return {
      error: "We couldn't delete your account. Nothing was removed. Try again.",
    };
  }

  // The session row is already gone; this clears the browser's cookie.
  await auth.api.signOut({ headers: await headers() });
  redirect("/sign-in?deleted=1");
}
