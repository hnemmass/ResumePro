import { randomUUID } from "node:crypto";
import { db } from "./client";
import { requireId } from "./require-id";

export const profileSaveKey = (userId: string) => `profile-save:${userId}`;
export const profileImportKey = (userId: string) => `profile-import:${userId}`;
export const jobAnalysisKey = (userId: string) => `job-analysis:${userId}`;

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
