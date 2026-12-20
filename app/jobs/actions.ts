"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { analyzeJob, type JobAnalysis } from "@/lib/ai/analysis";
import { AiError, type AiFailure } from "@/lib/ai/client";
import { getCurrentUser } from "@/lib/auth/require-user";
import { FreeAnalysisUsedError } from "@/lib/db/free-analysis";
import { createJob, getJob, linkRequirement, saveAnalysis } from "@/lib/db/jobs";
import { getProfile, saveProfile } from "@/lib/db/profile";
import { jobAnalysisKey, requirementAddKey, withinLimit } from "@/lib/db/rate-limit";
import { analysisAllowance } from "@/lib/job/allowance";
import { FREE_ANALYSIS_USED } from "@/lib/job/free-text";
import { clipName, readPost } from "@/lib/job/post";
import { analysisSchema, checkSources } from "@/lib/job/schema";
import { log } from "@/lib/log";
import { withSkill } from "@/lib/profile/add-skill";
import { emptyProfile } from "@/lib/profile/empty";
import { MAX_ENTRIES, MAX_NAME, profileSchema, storable } from "@/lib/profile/schema";

export type AnalyzeOutcome =
  | { status: "done"; jobId: string }
  | { status: "failed"; error: string };

/** The daily limit is on paid calls; this stops a flood of free ones. */
const MAX_TRIES_PER_MINUTE = 10;

const FAILED = "We couldn't analyse the job. Try again.";
const TOO_MUCH =
  "Your profile and this post are too long together. Shorten one of them.";

const AI_ERRORS: Record<AiFailure, string> = {
  not_configured: "Job analysis isn't available right now.",
  limit: "You've used your 10 analyses in the last 24 hours. Try again later.",
  busy: "Job analysis has reached its daily limit for everyone. Try again later.",
  too_long: TOO_MUCH,
  cut_off: TOO_MUCH,
  over_limits: TOO_MUCH,
  refused: "We couldn't analyse that post. Check that it's a job post.",
  unreadable: FAILED,
  failed: FAILED,
};

const POST_ERRORS = {
  too_short: "Paste the whole job post: at least 200 characters.",
  too_long: "That post is over 20,000 characters. Paste just the job post.",
};

const PROBLEMS = {
  not_a_job: "That doesn't look like a job post. Check what you pasted.",
  empty_profile: "Your profile is empty. Add your experience first.",
};

const inputSchema = z.object({
  post: z.string(),
  title: z.string(),
  company: z.string(),
});

const failed = (error: string): AnalyzeOutcome => ({ status: "failed", error });

/** The screen that asked may still offer the analysis, so it is drawn again. */
function usedUp(): AnalyzeOutcome {
  revalidatePath("/jobs", "layout");
  return failed(FREE_ANALYSIS_USED);
}

/**
 * Runs for the signed-in user, if the screen that asked is still theirs.
 * Answered rather than redirected, so the typed text stays on screen.
 */
async function asOwner(
  ownerId: unknown,
  run: (userId: string, usesFreeAnalysis: boolean) => Promise<AnalyzeOutcome>,
): Promise<AnalyzeOutcome> {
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
    const key = jobAnalysisKey(user.id);
    if (!(await withinLimit(key, MAX_TRIES_PER_MINUTE, 60_000))) {
      return failed("Too many tries. Wait a minute, then try again.");
    }
    // A look before paying for the call. Saving is what holds the limit.
    const allowance = await analysisAllowance(user);
    if (allowance === "used") return usedUp();
    return await run(user.id, allowance === "free");
  } catch (error) {
    if (error instanceof FreeAnalysisUsedError) return usedUp();
    if (error instanceof AiError) return failed(AI_ERRORS[error.reason]);
    // A database error message can quote the post, so only its kind is logged.
    const { name, code } = error as { name?: string; code?: string };
    log.error("job analysis failed", { userId: user.id, errorName: name, code });
    return failed(FAILED);
  }
}

async function analyzeFor(userId: string, post: string): Promise<JobAnalysis> {
  const stored = await getProfile(userId);
  return analyzeJob(userId, post, stored?.data ?? emptyProfile());
}

/** Every argument comes from the browser, so none is trusted. */
export async function analyzeJobAction(
  input: unknown,
  ownerId: unknown,
): Promise<AnalyzeOutcome> {
  return asOwner(ownerId, async (userId, usesFreeAnalysis) => {
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) return failed("Reload the page and try again.");
    const read = readPost(parsed.data.post);
    if (!read.ok) return failed(POST_ERRORS[read.problem]);

    const result = await analyzeFor(userId, read.post);
    if (!result.ok) return failed(PROBLEMS[result.problem]);

    const job = {
      title: clipName(parsed.data.title) || result.title,
      company: clipName(parsed.data.company) || result.company,
      postText: read.post,
      analysis: result.analysis,
    };
    const jobId = await createJob(userId, job, { usesFreeAnalysis });
    revalidatePath("/applications");
    return { status: "done", jobId };
  });
}

/** Compares the saved post with the profile as it is now. */
export async function reanalyzeJobAction(
  jobId: unknown,
  ownerId: unknown,
): Promise<AnalyzeOutcome> {
  return asOwner(ownerId, async (userId, usesFreeAnalysis) => {
    const id = z.string().min(1).max(64).safeParse(jobId);
    const job = id.success ? await getJob(userId, id.data) : null;
    if (!job) return failed("That job no longer exists.");

    const result = await analyzeFor(userId, job.postText);
    if (!result.ok) return failed(PROBLEMS[result.problem]);

    await saveAnalysis(userId, job.id, result.analysis, { usesFreeAnalysis });
    revalidatePath(`/jobs/${job.id}`);
    return { status: "done", jobId: job.id };
  });
}

export type AddOutcome =
  | { status: "added"; name: string }
  | { status: "failed"; error: string };

const addSchema = z.object({
  jobId: z.string().min(1).max(64),
  requirementId: z.string().min(1).max(64),
  name: storable.trim().min(1).max(MAX_NAME),
});

/**
 * Adds a skill the owner typed or confirmed to their profile, from a
 * requirement Review shows as missing. Nothing is added that they didn't see.
 * Every argument comes from the browser, so none is trusted.
 */
export async function addRequirementAction(
  jobId: unknown,
  requirementId: unknown,
  name: unknown,
  ownerId: unknown,
): Promise<AddOutcome> {
  const fail = (error: string): AddOutcome => ({ status: "failed", error });
  const user = await getCurrentUser();
  if (!user) return fail("You're signed out. Sign in again in a new tab, then try again.");
  if (ownerId !== user.id) {
    return fail("You're signed in to a different account now. Reload the page and try again.");
  }

  const input = addSchema.safeParse({ jobId, requirementId, name });
  if (!input.success) return fail("Type the skill to add, in 200 characters or fewer.");

  try {
    if (!(await withinLimit(requirementAddKey(user.id), MAX_TRIES_PER_MINUTE, 60_000))) {
      return fail("Too many tries. Wait a minute, then try again.");
    }
    const job = await getJob(user.id, input.data.jobId);
    const analysis = analysisSchema.safeParse(job?.analysis);
    const stored = await getProfile(user.id);
    const current = stored?.data ?? emptyProfile();
    // Judged as the screen shows it: against the profile as it is now.
    const claim = analysis.success
      ? checkSources(analysis.data.requirements, current).find(
          ({ id }) => id === input.data.requirementId,
        )
      : undefined;
    if (!job || !analysis.success || !claim) {
      return fail("That job no longer exists. Reload the page.");
    }
    if (claim.status === "met") return fail("Your profile already covers this.");

    const { profile, skillId } = withSkill(current, input.data.name, randomUUID());
    if (profile !== stored?.data) {
      if (!profileSchema.safeParse(profile).success) {
        return fail(`Your profile holds the most skills it can (${MAX_ENTRIES}). Remove one first.`);
      }
      const saved = await saveProfile(user.id, profile, stored?.updatedAt ?? null);
      if (saved.status !== "saved") {
        return fail("Your profile changed somewhere else. Reload the page, then try again.");
      }
    }
    if (!(await linkRequirement(user.id, job.id, analysis.data, claim.id, skillId))) {
      revalidatePath("/profile");
      return fail(`“${input.data.name}” is in your profile now, but this job changed meanwhile. Reload the page.`);
    }

    revalidatePath(`/jobs/${job.id}`);
    revalidatePath("/profile");
    return { status: "added", name: input.data.name };
  } catch (error) {
    // A database error message can quote the profile, so only its kind is logged.
    const { name: errorName, code } = error as { name?: string; code?: string };
    log.error("adding a requirement failed", { userId: user.id, errorName, code });
    return fail("We couldn't add it to your profile. Try again.");
  }
}
