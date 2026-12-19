"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/require-user";
import { setJobStatus } from "@/lib/db/jobs";
import { statusKey, withinLimit } from "@/lib/db/rate-limit";
import { STATUS_NAMES } from "@/lib/job/status";
import { log } from "@/lib/log";

export type StatusOutcome =
  | { status: "saved" }
  | { status: "failed"; error: string };

/** A person changes a few; a script is stopped. */
const MAX_CHANGES_PER_MINUTE = 60;

const FAILED = "We couldn't save the status. Try again.";

const inputSchema = z.object({
  jobId: z.string().min(1).max(64),
  status: z.enum(Object.keys(STATUS_NAMES) as [keyof typeof STATUS_NAMES]),
});

const failed = (error: string): StatusOutcome => ({ status: "failed", error });

/** Every argument comes from the browser, so none is trusted. */
export async function setStatusAction(
  jobId: unknown,
  status: unknown,
  ownerId: unknown,
): Promise<StatusOutcome> {
  const user = await getCurrentUser();
  if (!user) {
    return failed("You're signed out. Sign in again in a new tab, then try again.");
  }
  if (ownerId !== user.id) {
    return failed("You're signed in to a different account now. Reload the page and try again.");
  }

  const input = inputSchema.safeParse({ jobId, status });
  if (!input.success) return failed("Reload the page and try again.");

  try {
    if (!(await withinLimit(statusKey(user.id), MAX_CHANGES_PER_MINUTE, 60_000))) {
      return failed("Too many tries. Wait a minute, then try again.");
    }
    const saved = await setJobStatus(user.id, input.data.jobId, input.data.status);
    if (!saved) return failed("This application no longer exists.");
    revalidatePath("/applications");
    return { status: "saved" };
  } catch (error) {
    const { name, code } = error as { name?: string; code?: string };
    log.error("saving a status failed", { userId: user.id, errorName: name, code });
    return failed(FAILED);
  }
}
