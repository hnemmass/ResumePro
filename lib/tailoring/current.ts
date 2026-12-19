/**
 * The resume a version stands for now: its accepted changes and the person's
 * edits, with the contact details the profile has today. What the export screen
 * shows and what the PDF holds.
 */

import { getProfile } from "@/lib/db/profile";
import type { getTailoredResume } from "@/lib/db/resumes";
import { emptyProfile } from "@/lib/profile/empty";
import { profileSchema, type Profile } from "@/lib/profile/schema";
import { editedResume, editsSchema, NO_EDITS } from "./edits";

type Version = NonNullable<Awaited<ReturnType<typeof getTailoredResume>>>;

/**
 * Null when the profile saved with the version cannot be read. Throws on
 * unreadable edits: a resume without them would not be what the person saw.
 */
export async function currentResume(
  userId: string,
  version: Version,
): Promise<Profile | null> {
  const snapshot = profileSchema.safeParse(version.profileSnapshot);
  if (!snapshot.success) return null;
  const edits = version.edits ? editsSchema.parse(version.edits) : NO_EDITS;
  const { contact } = (await getProfile(userId))?.data ?? emptyProfile();
  return editedResume({ ...snapshot.data, contact }, version.changes, edits);
}
