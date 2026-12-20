import { checkSources, type Requirement } from "@/lib/job/schema";
import { sourceLines } from "@/lib/job/sources";
import type { Profile } from "@/lib/profile/schema";

export type RequirementSummary = {
  met: number;
  total: number;
  /** By name, must-haves first. */
  missing: string[];
  unclear: string[];
};

const ORDER = { must: 0, nice: 1 } as const;

/** The line on top of Review: how much of the post the profile answers. */
export function summarizeRequirements(requirements: Requirement[]): RequirementSummary {
  const sorted = requirements.toSorted((a, b) => ORDER[a.importance] - ORDER[b.importance]);
  const named = (status: Requirement["status"]) =>
    sorted.filter((claim) => claim.status === status).map(({ text }) => text);

  return {
    met: requirements.filter(({ status }) => status === "met").length,
    total: requirements.length,
    missing: named("missing"),
    unclear: named("unclear"),
  };
}

/** A requirement with the profile lines it was matched to, as text. */
export type ShownRequirement = Requirement & { lines: string[] };

/** Checked against the profile as it is now, with each source's own words. */
export function showRequirements(
  requirements: Requirement[],
  profile: Profile,
): ShownRequirement[] {
  const sources = sourceLines(profile);
  return checkSources(requirements, profile).map((claim) => ({
    ...claim,
    // A source may since have been removed from the profile.
    lines: claim.sourceIds.flatMap((id) => sources.get(id) ?? []),
  }));
}
