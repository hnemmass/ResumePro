"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { saveProfile } from "@/lib/db/profile";
import { log } from "@/lib/log";
import { profileSchema } from "@/lib/profile/schema";

/** A two-page resume is under 20 KB; this leaves room and stops abuse. */
const MAX_PROFILE_BYTES = 200_000;

const versionSchema = z.iso.datetime().nullable();

export type SaveProfileResult =
  | { status: "saved"; updatedAt: string }
  | { status: "conflict" | "invalid" | "failed"; error: string };

const invalid = (error: string): SaveProfileResult => ({ status: "invalid", error });

/** Both arguments come from the browser, so neither is trusted. */
export async function saveProfileAction(
  data: unknown,
  updatedAt: unknown,
): Promise<SaveProfileResult> {
  // The id comes from the session, never from the caller.
  const user = await requireUser();

  const profile = profileSchema.safeParse(data);
  const version = versionSchema.safeParse(updatedAt);
  if (!profile.success || !version.success) {
    return invalid("We couldn't read your profile. Reload the page and try again.");
  }
  if (Buffer.byteLength(JSON.stringify(profile.data)) > MAX_PROFILE_BYTES) {
    return invalid("Your profile is too long to save. Shorten some entries.");
  }

  try {
    const result = await saveProfile(
      user.id,
      profile.data,
      version.data === null ? null : new Date(version.data),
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
