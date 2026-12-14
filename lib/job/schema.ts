/** What a job post asks for, and where the profile answers it. */

import { z } from "zod";
import { MAX_NAME, profileIds, type Profile } from "@/lib/profile/schema";

export const MAX_REQUIREMENTS = 50;

const id = z.string().min(1).max(64);

const requirement = z.object({
  id,
  text: z.string().min(1).max(MAX_NAME),
  importance: z.enum(["must", "nice"]),
  status: z.enum(["met", "missing", "unclear"]),
  sourceIds: z.array(id),
});

/** Stored with the job. */
export const analysisSchema = z.object({
  version: z.literal(1),
  requirements: z.array(requirement).max(MAX_REQUIREMENTS),
});

export type Requirement = z.infer<typeof requirement>;
export type Analysis = z.infer<typeof analysisSchema>;

/**
 * A model's claim holds only as far as its sources are in the profile: "met"
 * with none is unclear, and what is missing has none.
 */
export function checkSources(
  requirements: Requirement[],
  profile: Profile,
): Requirement[] {
  const known = new Set(profileIds(profile));

  return requirements.map((claim) => {
    if (claim.status === "missing") return { ...claim, sourceIds: [] };
    const sourceIds = [...new Set(claim.sourceIds)].filter((source) =>
      known.has(source),
    );
    const unproven = claim.status === "met" && sourceIds.length === 0;
    return { ...claim, sourceIds, status: unproven ? "unclear" : claim.status };
  });
}
