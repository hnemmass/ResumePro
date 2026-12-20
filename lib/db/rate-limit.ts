import { randomUUID } from "node:crypto";
import { db } from "./client";
import { requireId } from "./require-id";

export const profileSaveKey = (userId: string) => `profile-save:${userId}`;
export const profileImportKey = (userId: string) => `profile-import:${userId}`;
export const requirementAddKey = (userId: string) => `requirement-add:${userId}`;
export const jobAnalysisKey = (userId: string) => `job-analysis:${userId}`;
export const tailoringKey = (userId: string) => `tailoring:${userId}`;
export const reviewKey = (userId: string) => `review:${userId}`;
export const editsSaveKey = (userId: string) => `edits-save:${userId}`;
export const statusKey = (userId: string) => `status:${userId}`;
export const pdfKey = (userId: string) => `pdf:${userId}`;
/** Held while a PDF is being built. */
export const pdfRunKey = (userId: string) => `pdf-run:${userId}`;
/** Held while a tailoring is being written. */
export const tailoringRunKey = (userId: string) => `tailoring-run:${userId}`;

/** Gives back `key` before its window ends. */
export async function releaseLimit(key: string): Promise<void> {
  await db.rateLimit.deleteMany({ where: { key: requireId("key", key) } });
}

/** Counts one use of `key` and says whether it is within `max` for the window. */
export async function withinLimit(
  key: string,
  max: number,
  windowMs: number,
  now: number = Date.now(),
): Promise<boolean> {
  const at = BigInt(now);
  const expired = BigInt(now - windowMs);
  // One statement, so saves arriving together are all counted.
  const [row] = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "rateLimit" ("id", "key", "count", "lastRequest")
    VALUES (${randomUUID()}, ${requireId("key", key)}, 1, ${at})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "rateLimit"."lastRequest" <= ${expired}
        THEN 1 ELSE "rateLimit"."count" + 1 END,
      "lastRequest" = CASE WHEN "rateLimit"."lastRequest" <= ${expired}
        THEN ${at} ELSE "rateLimit"."lastRequest" END
    RETURNING "count"`;

  return row.count <= max;
}
