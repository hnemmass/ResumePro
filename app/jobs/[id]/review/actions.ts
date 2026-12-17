"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/require-user";
import { reviewKey, withinLimit } from "@/lib/db/rate-limit";
import {
  acceptAllChanges,
  getChangeDecisions,
  setChangeDecision,
} from "@/lib/db/resumes";
import type { ChangeDecision } from "@/lib/generated/prisma/enums";
import { log } from "@/lib/log";

export type SaveOutcome =
  /** `decisions` is what is saved now, where more than one could differ. */
  | { status: "saved"; decisions?: Record<string, ChangeDecision> }
  | { status: "failed"; error: string };

/** A person clicks through a few dozen changes; a script is stopped. */
const MAX_SAVES_PER_MINUTE = 120;

const FAILED = "We couldn't save that. Try again.";
const RELOAD = "Reload the page and try again.";

/** More than a tailoring suggests. */
const MAX_CHANGES = 1000;

const idSchema = z.string().min(1).max(64);
const idsSchema = z.array(idSchema).max(MAX_CHANGES);
const decisionSchema = z.enum(["PENDING", "ACCEPTED", "REJECTED"]);

const failed = (error: string): SaveOutcome => ({ status: "failed", error });

/** Saves for the signed-in user, if the screen that asked is still theirs. */
async function asOwner(
  ownerId: unknown,
  save: (userId: string) => Promise<SaveOutcome>,
): Promise<SaveOutcome> {
  const user = await getCurrentUser();
  if (!user) {
    return failed("You're signed out. Sign in again in a new tab, then try again.");
  }
  if (ownerId !== user.id) {
    return failed(
      "You're signed in to a different account now. Reload the page and try again.",
    );
  }

  try {
    if (!(await withinLimit(reviewKey(user.id), MAX_SAVES_PER_MINUTE, 60_000))) {
      return failed("Too many tries. Wait a minute, then try again.");
    }
    const outcome = await save(user.id);
    if (outcome.status === "saved") revalidatePath("/jobs", "layout");
    return outcome;
  } catch (error) {
    // A database error message can quote the resume, so only its kind is logged.
    const { name, code } = error as { name?: string; code?: string };
    log.error("saving a decision failed", { userId: user.id, errorName: name, code });
    return failed(FAILED);
  }
}

/** Every argument comes from the browser, so none is trusted. */
export async function decideChangeAction(
  changeId: unknown,
  decision: unknown,
  ownerId: unknown,
): Promise<SaveOutcome> {
  return asOwner(ownerId, async (userId) => {
    const id = idSchema.safeParse(changeId);
    const decided = decisionSchema.safeParse(decision);
    if (!id.success || !decided.success) return failed(RELOAD);

    const saved = await setChangeDecision(userId, id.data, decided.data);
    return saved ? { status: "saved" } : failed("That change no longer exists.");
  });
}

export async function acceptAllAction(
  resumeId: unknown,
  changeIds: unknown,
  ownerId: unknown,
): Promise<SaveOutcome> {
  return asOwner(ownerId, async (userId) => {
    const id = idSchema.safeParse(resumeId);
    const listed = idsSchema.safeParse(changeIds);
    if (!id.success || !listed.success) return failed(RELOAD);

    await acceptAllChanges(userId, id.data, listed.data);
    // Another tab may have decided some of them first.
    const decisions = await getChangeDecisions(userId, id.data);
    if (Object.keys(decisions).length === 0) {
      return failed("This version no longer exists.");
    }
    return { status: "saved", decisions };
  });
}
