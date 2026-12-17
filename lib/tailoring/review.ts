/** Saved changes as a person reads them: where each is, and what it rests on. */

import type { Requirement } from "@/lib/job/schema";
import { sourceLines } from "@/lib/job/sources";
import type { Profile } from "@/lib/profile/schema";
import type { ProposedChange } from "./changes";

type Saved = ProposedChange & { id: string };

export type ReviewedChange = {
  id: string;
  kind: ProposedChange["kind"];
  heading: string;
  before: string;
  after: string;
  reason: string;
  /** The profile's own lines that a rewrite states. */
  sources: string[];
  /** What a new order drops from this version. */
  leftOut: string[];
  flag: string | null;
  /** What the job asks for that this change makes clearer. */
  highlights: string[];
};

type Entry = Profile["experience"][number] | Profile["projects"][number];

/** Empty for an entry added and not yet named. */
const entryName = (entry: Entry | undefined) => {
  if (!entry) return "";
  return "title" in entry
    ? [entry.title, entry.company].filter(Boolean).join(", ")
    : entry.name;
};

const entriesOf = ({ experience, projects }: Profile) => [
  ...experience,
  ...projects,
];

function headingOf({ kind, targetId }: Saved, profile: Profile): string {
  if (kind === "ORDER_SKILLS") return "Order of skills";
  if (kind === "ORDER_PROJECTS") return "Order of projects";
  if (kind === "ORDER_BULLETS") {
    const name = entryName(entriesOf(profile).find((item) => item.id === targetId));
    return name ? `Order of bullets under ${name}` : "Order of bullets";
  }
  if (profile.summary?.id === targetId) return "Summary";
  const name = entryName(
    entriesOf(profile).find((item) =>
      item.bullets.some((bullet) => bullet.id === targetId),
    ),
  );
  return name ? `Bullet under ${name}` : "Rewritten line";
}

/** The list an order change puts in a new order. */
function orderedList(
  { kind, targetId }: Saved,
  profile: Profile,
): { id: string; label: string }[] {
  if (kind === "ORDER_SKILLS") {
    return profile.skills.map(({ id, name }) => ({ id, label: name }));
  }
  if (kind === "ORDER_PROJECTS") {
    return profile.projects.map(({ id, name }) => ({ id, label: name }));
  }
  if (kind !== "ORDER_BULLETS") return [];
  const entry = entriesOf(profile).find((item) => item.id === targetId);
  return (entry?.bullets ?? []).map(({ id, text }) => ({ id, label: text }));
}

/** `snapshot` is null when the saved profile cannot be read. */
export function reviewChanges(
  changes: Saved[],
  snapshot: Profile | null,
  requirements: readonly Requirement[] = [],
): ReviewedChange[] {
  const lines = snapshot ? sourceLines(snapshot) : new Map<string, string>();

  return changes.map((change) => {
    const { id, kind, before, after, reason, sourceIds, flag } = change;
    const clearer = new Set(change.requirementIds);
    const rewrite = kind === "REWRITE";
    const kept = new Set(sourceIds);

    return {
      id,
      kind,
      heading: snapshot ? headingOf(change, snapshot) : "Rewritten line",
      before,
      after,
      reason,
      sources: rewrite ? sourceIds.flatMap((line) => lines.get(line) ?? []) : [],
      leftOut: snapshot
        ? orderedList(change, snapshot)
            .filter((item) => !kept.has(item.id) && item.label)
            .map((item) => item.label)
        : [],
      flag,
      highlights: requirements
        .filter((requirement) => clearer.has(requirement.id))
        .map((requirement) => requirement.text),
    };
  });
}
