"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/require-user";
import { editsSaveKey, reviewKey, withinLimit } from "@/lib/db/rate-limit";
import {
  acceptAllChanges,
  getChangeDecisions,
  getTailoredResume,
  saveResumeEdits,
  setChangeDecision,
} from "@/lib/db/resumes";
import type { ChangeDecision } from "@/lib/generated/prisma/enums";
import { log } from "@/lib/log";
import type { SaveOutcome as EditsOutcome } from "@/lib/profile/autosave";
import { profileSchema } from "@/lib/profile/schema";
import { applyChanges } from "@/lib/tailoring/apply";
import { applyEdits, editsSchema } from "@/lib/tailoring/edits";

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

/** Far more than autosave makes while someone types. */
const MAX_EDIT_SAVES_PER_MINUTE = 120;
/** As much as a whole profile may be. */
const MAX_EDIT_BYTES = 200_000;

const versionSchema = z.iso.datetime().nullable();
const writerSchema = z.object({ id: z.uuid(), seq: z.int32().positive() });

const EDITS_FAILED = "We couldn't save your edits. Try again.";

const unsaved = (
  status: "conflict" | "invalid" | "failed" | "signed-out",
  error: string,
): EditsOutcome => ({ status, error });

/**
 * Saves the edits to one version. The whole resume they make has to pass the
 * profile's own limits. Every argument comes from the browser.
 */
export async function saveEditsAction(
  resumeId: unknown,
  data: unknown,
  updatedAt: unknown,
  writtenBy: unknown,
  ownerId: unknown,
): Promise<EditsOutcome> {
  // Answered rather than redirected, so the typed text stays on screen.
  const user = await getCurrentUser();
  if (!user) {
    return unsaved("signed-out", "You're signed out. Sign in again in a new tab, then try again.");
  }
  if (ownerId !== user.id) {
    return unsaved(
      "signed-out",
      "You're signed in to a different account now. Sign in as this resume's owner, then try again.",
    );
  }

  const id = idSchema.safeParse(resumeId);
  const edits = editsSchema.safeParse(data);
  const version = versionSchema.safeParse(updatedAt);
  const writer = writerSchema.safeParse(writtenBy);
  if (!id.success || !edits.success || !version.success || !writer.success) {
    return unsaved("invalid", "We couldn't read your edits. Shorten long entries, or reload the page.");
  }
  if (Buffer.byteLength(JSON.stringify(edits.data)) > MAX_EDIT_BYTES) {
    return unsaved("invalid", "Your edits are too long to save. Shorten some entries.");
  }

  try {
    if (!(await withinLimit(editsSaveKey(user.id), MAX_EDIT_SAVES_PER_MINUTE, 60_000))) {
      return unsaved("failed", "Too many saves. Wait a minute, then try again.");
    }
    const resume = await getTailoredResume(user.id, id.data);
    const snapshot = profileSchema.safeParse(resume?.profileSnapshot);
    if (!resume || !snapshot.success) {
      return unsaved("conflict", "This version no longer exists. Reload to see the newest one.");
    }
    // With every change accepted or not, the edits sit on the same entries.
    const tailored = applyChanges(snapshot.data, resume.changes);
    if (!profileSchema.safeParse(applyEdits(tailored, edits.data)).success) {
      return unsaved("invalid", "This is more than a resume can hold. Shorten some entries.");
    }

    const result = await saveResumeEdits(
      user.id,
      id.data,
      edits.data,
      version.data === null ? null : new Date(version.data),
      writer.data,
    );
    if (result.status === "conflict") {
      return unsaved("conflict", "This resume changed somewhere else. Reload to see the newer version.");
    }
    revalidatePath("/jobs", "layout");
    return { status: "saved", updatedAt: result.updatedAt.toISOString() };
  } catch (error) {
    // A database error message can quote the resume, so only its kind is logged.
    const { name, code } = error as { name?: string; code?: string };
    log.error("saving edits failed", { userId: user.id, errorName: name, code });
    return unsaved("failed", EDITS_FAILED);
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
