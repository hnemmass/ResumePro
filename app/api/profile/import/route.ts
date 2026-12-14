/**
 * Takes a PDF resume and answers with a draft profile. Nothing is saved: the
 * browser loads the draft into the editor. A route, so that Cancel can abort.
 */

import { after } from "next/server";
import { AiError, type AiFailure } from "@/lib/ai/client";
import { importResume, type ImportedResume } from "@/lib/ai/import";
import { getCurrentUser } from "@/lib/auth/require-user";
import { profileImportKey, withinLimit } from "@/lib/db/rate-limit";
import { parseEnv } from "@/lib/env";
import { log } from "@/lib/log";
import { OWNER_HEADER, TOO_BIG } from "@/lib/profile/import-request";
import { readPdf } from "@/lib/profile/upload";

/** Time for the token count and the call to Claude, with room to spare. */
export const maxDuration = 90;

/** The daily limit is on paid calls; this stops a flood of free ones. */
const MAX_TRIES_PER_MINUTE = 10;

export type ImportResponse =
  | { success: true; data: ImportedResume; error: null }
  | { success: false; data: null; error: string };

type Refusal = { status: number; error: string };

const FAILED: Refusal = {
  status: 502,
  error: "We couldn't read your resume. Try again.",
};

const AI_REFUSALS: Record<AiFailure, Refusal> = {
  not_configured: { status: 503, error: "Import isn't available right now." },
  limit: {
    status: 429,
    error: "You've used your 5 imports in the last 24 hours. Try again later.",
  },
  busy: {
    status: 429,
    error: "Import has reached its daily limit for everyone. Try again later.",
  },
  too_long: {
    status: 422,
    error: "That file is too long to import. Upload just your resume.",
  },
  cut_off: {
    status: 422,
    error: "That file is too long to import. Upload just your resume.",
  },
  over_limits: {
    status: 422,
    error:
      "Your resume has more entries or longer text than a profile holds, so it wasn't imported. Shorten it, then upload it again.",
  },
  unreadable: {
    status: 422,
    error: "We couldn't open that PDF. It may be damaged, too long or locked with a password.",
  },
  refused: {
    status: 422,
    error: "We couldn't read that file. Upload a different one.",
  },
  failed: FAILED,
};

const UPLOAD_REFUSALS = {
  too_big: {
    status: 413,
    error: TOO_BIG,
  },
  not_pdf: { status: 415, error: "Upload a PDF file." },
};

function answer(body: ImportResponse, status: number): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

const refuse = ({ status, error }: Refusal) =>
  answer({ success: false, data: null, error }, status);

async function importFor(userId: string, request: Request): Promise<Response> {
  const key = profileImportKey(userId);
  if (!(await withinLimit(key, MAX_TRIES_PER_MINUTE, 60_000))) {
    return refuse({
      status: 429,
      error: "Too many tries. Wait a minute, then try again.",
    });
  }
  const upload = await readPdf(request);
  if (!upload.ok) return refuse(UPLOAD_REFUSALS[upload.problem]);

  const reading = importResume(userId, upload.pdf, request.signal);
  // Vercel stops a cancelled request at once; a paid call must finish and be recorded.
  after(reading.catch(() => {}));
  const data = await reading;
  return answer({ success: true, data, error: null }, 200);
}

export async function POST(request: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) {
    return refuse({
      status: 401,
      error: "You're signed out. Sign in again in a new tab, then try again.",
    });
  }
  const { origin } = new URL(parseEnv(process.env).BETTER_AUTH_URL);
  // Otherwise another site could spend this user's imports.
  if (request.headers.get("origin") !== origin) {
    return refuse({ status: 403, error: "Reload the page and try again." });
  }
  // The screen that sent the file may belong to an account since signed out.
  if (request.headers.get(OWNER_HEADER) !== user.id) {
    return refuse({
      status: 409,
      error:
        "You're signed in to a different account now. Sign in as this profile's owner, then try again.",
    });
  }

  try {
    return await importFor(user.id, request);
  } catch (error) {
    // Nobody is waiting for this answer.
    if (request.signal.aborted) {
      return refuse({ status: 400, error: "Import cancelled." });
    }
    if (error instanceof AiError) return refuse(AI_REFUSALS[error.reason]);
    // A database error message can quote the resume, so only its kind is logged.
    const { name, code } = error as { name?: string; code?: string };
    log.error("resume import failed", { userId: user.id, errorName: name, code });
    return refuse({
      status: 500,
      error: "We couldn't import your resume. Try again.",
    });
  }
}
