/**
 * Builds the PDF of one tailored version: the accepted changes and the person's
 * edits, with the contact details their profile has now. Nothing is stored.
 */

import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/require-user";
import { getProfile } from "@/lib/db/profile";
import {
  pdfKey,
  pdfRunKey,
  releaseLimit,
  withinLimit,
} from "@/lib/db/rate-limit";
import { getTailoredResume } from "@/lib/db/resumes";
import { log } from "@/lib/log";
import { emptyProfile } from "@/lib/profile/empty";
import { resumeContent } from "@/lib/profile/resume";
import { profileSchema } from "@/lib/profile/schema";
import { editedResume, editsSchema, NO_EDITS } from "@/lib/tailoring/edits";
import { renderClassic } from "@/templates/classic";
import { allText, printableContent } from "@/templates/content";
import { missingCharacters } from "@/templates/fonts";

export const maxDuration = 60;

const MAX_PER_MINUTE = 10;
/** How many of the characters it cannot print a refusal names. */
const NAMED = 10;
/** Several times a long resume. Laying out far more would tie up the server. */
const MAX_CHARACTERS = 40_000;
const MAX_LINES = 600;

const GONE = "That resume no longer exists.";
const FAILED = "We couldn't build your PDF. Try again.";

function refuse(status: number, error: string): Response {
  return Response.json(
    { success: false, data: null, error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function tooLong(texts: string[]): boolean {
  const lines = texts.flatMap((text) => (text ? text.split("\n") : []));
  return (
    lines.length > MAX_LINES ||
    lines.reduce((total, line) => total + line.length, 0) > MAX_CHARACTERS
  );
}

/** A character as it looks, or its number when there is nothing to see. */
const shown = (character: string) =>
  /[\p{L}\p{N}\p{P}\p{S}]/u.test(character)
    ? character
    : `U+${character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`;

/** A plain name for any browser, and the person's own spelling for the rest. */
function disposition(name: string): string {
  const parts = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  const full = [...parts, "resume.pdf"].join("-");
  const plain = full
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^A-Za-z0-9.-]/g, "");
  const header = `attachment; filename="${plain.replace(/^-+/, "")}"`;
  return plain === full
    ? header
    : `${header}; filename*=UTF-8''${encodeURIComponent(full)}`;
}

async function build(userId: string, resumeId: string): Promise<Response> {
  const tailored = await getTailoredResume(userId, resumeId);
  if (!tailored) return refuse(404, GONE);
  const snapshot = profileSchema.safeParse(tailored.profileSnapshot);
  if (!snapshot.success) {
    return refuse(422, "This version can't be opened. Tailor again.");
  }
  // Throws on unreadable edits: a PDF without them would not be what was seen.
  const edits = tailored.edits ? editsSchema.parse(tailored.edits) : NO_EDITS;
  const { contact } = (await getProfile(userId))?.data ?? emptyProfile();
  const resume = editedResume(
    { ...snapshot.data, contact },
    tailored.changes,
    edits,
  );

  const content = printableContent(resumeContent(resume));
  if (!content.name && !content.contact.length && !content.sections.length) {
    return refuse(422, "There's nothing to print yet.");
  }
  const texts = allText(content);
  if (tooLong(texts)) {
    return refuse(422, "This resume is too long to make a PDF of. Shorten it.");
  }
  const missing = await missingCharacters(texts);
  if (missing.length > 0) {
    return refuse(
      422,
      `The PDF's font can't print these characters: ${missing.slice(0, NAMED).map(shown).join(" ")}. Change them under "Edit resume" or in your profile.`,
    );
  }

  return new Response(new Uint8Array(await renderClassic(content)), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": disposition(content.name),
      "Cache-Control": "no-store",
    },
  });
}

/** One at a time for each person. A run cut off by the platform frees itself. */
async function buildOnce(userId: string, resumeId: string): Promise<Response> {
  const key = pdfRunKey(userId);
  if (!(await withinLimit(key, 1, maxDuration * 1000))) {
    return refuse(409, "Your PDF is already being built. Try again in a moment.");
  }
  try {
    return await build(userId, resumeId);
  } finally {
    // A failure here must not lose the answer: the hold ends by itself.
    await releaseLimit(key).catch(() => {
      log.error("pdf.hold_not_released", { userId });
    });
  }
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return refuse(401, "You're signed out. Sign in, then try again.");

  try {
    if (!(await withinLimit(pdfKey(user.id), MAX_PER_MINUTE, 60_000))) {
      return refuse(429, "Too many downloads. Wait a minute, then try again.");
    }
    const id = z.string().min(1).max(64).safeParse((await params).id);
    if (!id.success) return refuse(404, GONE);

    return await buildOnce(user.id, id.data);
  } catch (error) {
    // An error message can quote the resume, so only its kind is logged.
    const { name, code } = error as { name?: string; code?: string };
    log.error("pdf.failed", { userId: user.id, errorName: name, code });
    return refuse(500, FAILED);
  }
}
