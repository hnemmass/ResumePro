/**
 * Tailors the resume to a saved job and stores the version under it. A route,
 * so that the minutes it takes hold up none of the screen's server actions.
 */

import { after } from "next/server";
import { z } from "zod";
import { AiError, type AiFailure } from "@/lib/ai/client";
import { tailorResume } from "@/lib/ai/tailoring";
import { getCurrentUser } from "@/lib/auth/require-user";
import { hasPaidPlan } from "@/lib/billing/paid";
import { FAIR_USE_TAILORINGS, FAIR_USE_WINDOW_MS } from "@/lib/billing/plans";
import { getJob } from "@/lib/db/jobs";
import { getProfile } from "@/lib/db/profile";
import {
  releaseLimit,
  tailoringKey,
  tailoringRunKey,
  withinLimit,
} from "@/lib/db/rate-limit";
import { createTailoredResume } from "@/lib/db/resumes";
import { type UsageLimit, usageLimitReached } from "@/lib/db/usage";
import { parseEnv } from "@/lib/env";
import { readPost } from "@/lib/job/post";
import {
  analysisSchema,
  checkSources,
  type Requirement,
} from "@/lib/job/schema";
import { log } from "@/lib/log";
import { emptyProfile } from "@/lib/profile/empty";
import type { Profile } from "@/lib/profile/schema";
import { OWNER_HEADER } from "@/lib/profile/import-request";

/** The writing call may take 240 seconds, and the fact check follows it. */
export const maxDuration = 300;

/** The daily limit is on paid calls; this stops a flood of free ones. */
const MAX_TRIES_PER_MINUTE = 5;

const RUNNING: Refusal = {
  status: 409,
  error:
    "A tailoring is already being written. Reload the page in a few minutes.",
};

export type TailorResponse =
  | { success: true; data: { resumeId: string }; error: null }
  | { success: false; data: null; error: string };

type Refusal = { status: number; error: string };

const FAILED: Refusal = {
  status: 502,
  error: "We couldn't tailor your resume. Try again.",
};

const TOO_LONG: Refusal = {
  status: 422,
  error:
    "Your profile and this post are too long together. Shorten your profile.",
};

/**
 * Fair use on the paid plan, over the daily limit. Not a limit on everyone.
 * A look, not a hold: one run at a time can pass it by one at most.
 */
const FAIR_USE: UsageLimit = {
  max: FAIR_USE_TAILORINGS,
  appMax: Number.POSITIVE_INFINITY,
  windowMs: FAIR_USE_WINDOW_MS,
};

const FAIR_USE_REACHED: Refusal = {
  status: 429,
  error: `You've made ${FAIR_USE_TAILORINGS} tailored resumes in the last 30 days, the plan's fair-use limit. Try again in a few days.`,
};

const GONE: Refusal = { status: 404, error: "That job no longer exists." };

const EMPTY_PROFILE: Refusal = {
  status: 422,
  error: "There's nothing to tailor yet. Add your experience first.",
};

const AI_REFUSALS: Record<AiFailure, Refusal> = {
  not_configured: { status: 503, error: "Tailoring isn't available right now." },
  limit: {
    status: 429,
    error: "You've used your 3 tailorings in the last 24 hours. Try again later.",
  },
  busy: {
    status: 429,
    error: "Tailoring has reached its daily limit for everyone. Try again later.",
  },
  too_long: TOO_LONG,
  cut_off: TOO_LONG,
  over_limits: TOO_LONG,
  refused: {
    status: 422,
    error: "We couldn't tailor your resume to that post.",
  },
  unreadable: FAILED,
  failed: FAILED,
};

function answer(body: TailorResponse, status: number): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

const refuse = ({ status, error }: Refusal) =>
  answer({ success: false, data: null, error }, status);

/**
 * What the version is scored against. None, so that it is tailored with no
 * score, when there is no readable analysis, or every line it points at is
 * gone, as after importing the resume again.
 */
function requirementsFor(stored: unknown, profile: Profile): Requirement[] {
  const analysis = analysisSchema.safeParse(stored);
  if (!analysis.success) return [];
  const claimed = analysis.data.requirements;
  const checked = checkSources(claimed, profile);
  const sourced = (list: Requirement[]) =>
    list.some(({ sourceIds }) => sourceIds.length > 0);
  return sourced(claimed) && !sourced(checked) ? [] : checked;
}

async function tailorAndSave(userId: string, jobId: string): Promise<Response> {
  const job = await getJob(userId, jobId);
  if (!job) return refuse(GONE);
  const read = readPost(job.postText);
  if (!read.ok) return refuse(FAILED);
  const profile = (await getProfile(userId))?.data ?? emptyProfile();

  const requirements = requirementsFor(job.analysis, profile);
  const tailoring = await tailorResume(userId, read.post, profile, {
    requirements,
  });
  if (!tailoring.ok) return refuse(EMPTY_PROFILE);

  const resumeId = await createTailoredResume(userId, job.id, {
    snapshot: profile,
    result: tailoring.reply,
    model: tailoring.model,
    changes: tailoring.changes,
    requirements,
    shownIds: tailoring.shownIds,
  });
  if (!resumeId) return refuse(GONE);

  return answer({ success: true, data: { resumeId }, error: null }, 200);
}

/**
 * One at a time for each person, as a reload or a second tab would otherwise
 * pay for another. A run cut off by the platform frees itself after its time.
 */
async function tailorOnce(userId: string, jobId: string): Promise<Response> {
  const key = tailoringRunKey(userId);
  if (!(await withinLimit(key, 1, maxDuration * 1000))) return refuse(RUNNING);
  try {
    return await tailorAndSave(userId, jobId);
  } finally {
    // A failure here must not lose the answer: the hold ends by itself.
    await releaseLimit(key).catch(() => {
      log.error("tailoring hold not released", { userId });
    });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) {
    return refuse({
      status: 401,
      error: "You're signed out. Sign in again in a new tab, then try again.",
    });
  }
  const { origin } = new URL(parseEnv(process.env).BETTER_AUTH_URL);
  // Otherwise another site could spend this user's tailorings.
  if (request.headers.get("origin") !== origin) {
    return refuse({ status: 403, error: "Reload the page and try again." });
  }
  // The screen that asked may belong to an account since signed out.
  if (request.headers.get(OWNER_HEADER) !== user.id) {
    return refuse({
      status: 409,
      error:
        "You're signed in to a different account now. Reload the page and try again.",
    });
  }
  try {
    // Before anything that costs money.
    if (!(await hasPaidPlan(user))) {
      return refuse({ status: 403, error: "Tailoring comes with the paid plan." });
    }
    const key = tailoringKey(user.id);
    if (!(await withinLimit(key, MAX_TRIES_PER_MINUTE, 60_000))) {
      return refuse({
        status: 429,
        error: "Too many tries. Wait a minute, then try again.",
      });
    }
    if (await usageLimitReached(user.id, "tailoring", FAIR_USE)) {
      return refuse(FAIR_USE_REACHED);
    }
    const id = z.string().min(1).max(64).safeParse((await params).id);
    if (!id.success) return refuse(GONE);

    const work = tailorOnce(user.id, id.data);
    // A paid call must be recorded and saved even if the browser goes away.
    after(work.catch(() => {}));
    return await work;
  } catch (error) {
    if (error instanceof AiError) return refuse(AI_REFUSALS[error.reason]);
    // A database error message can quote the resume, so only its kind is logged.
    const { name, code } = error as { name?: string; code?: string };
    log.error("tailoring failed", { userId: user.id, errorName: name, code });
    return refuse({ ...FAILED, status: 500 });
  }
}
