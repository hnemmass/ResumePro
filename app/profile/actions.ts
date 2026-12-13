"use server";

import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/require-user";
import { saveProfile } from "@/lib/db/profile";
import { profileSaveKey, withinLimit } from "@/lib/db/rate-limit";
import { log } from "@/lib/log";
import type { SaveOutcome } from "@/lib/profile/autosave";
import { profileSchema } from "@/lib/profile/schema";

/** A two-page resume is under 20 KB; this leaves room and stops abuse. */
const MAX_PROFILE_BYTES = 200_000;

/** Far more than autosave makes while someone types. */
const MAX_SAVES_PER_MINUTE = 120;

const versionSchema = z.iso.datetime().nullable();
const writerSchema = z.object({ id: z.uuid(), seq: z.int32().positive() });

const invalid = (error: string): SaveOutcome => ({ status: "invalid", error });
const signedOut = (error: string): SaveOutcome => ({ status: "signed-out", error });
/** Every argument comes from the browser, so none is trusted. */
export async function saveProfileAction(
  data: unknown,
  updatedAt: unknown,
  writtenBy: unknown,
  ownerId: unknown,
): Promise<SaveOutcome> {
  // Answered rather than redirected, so the typed text stays on screen.
  const user = await getCurrentUser();
  if (!user) {
    return signedOut("You're signed out. Sign in again in a new tab, then try again.");
  }
  // The id written to comes from the session; the caller's only has to match it.
  if (ownerId !== user.id) {
    return signedOut(
      "You're signed in to a different account now. Sign in as this profile's owner, then try again.",
    );
  }

  const profile = profileSchema.safeParse(data);
  const version = versionSchema.safeParse(updatedAt);
  const writer = writerSchema.safeParse(writtenBy);
  if (!profile.success || !version.success || !writer.success) {
    return invalid("We couldn't read your profile. Reload the page and try again.");
  }
  if (Buffer.byteLength(JSON.stringify(profile.data)) > MAX_PROFILE_BYTES) {
    return invalid("Your profile is too long to save. Shorten some entries.");
  }

  try {
    if (!(await withinLimit(profileSaveKey(user.id), MAX_SAVES_PER_MINUTE, 60_000))) {
      return { status: "failed", error: "Too many saves. Wait a minute, then try again." };
    }
    const result = await saveProfile(
      user.id,
      profile.data,
      version.data === null ? null : new Date(version.data),
      writer.data,
    );
    if (result.status === "saved") {
      return { status: "saved", updatedAt: result.updatedAt.toISOString() };
    }
    return {
      status: "conflict",
      error: "This profile changed somewhere else. Reload to see the newer version.",
    };
  } catch (error) {
    // A database error message can quote the resume, so only its kind is logged.
    const { name, code } = error as { name?: string; code?: string };
    log.error("profile save failed", { userId: user.id, errorName: name, code });
    return { status: "failed", error: "We couldn't save your profile. Try again." };
  }
}
