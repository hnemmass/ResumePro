/**
 * "Shown clearly": how much of what the job post asks for the resume, as the
 * person has it now, puts where a reader sees it.
 */

import { WEIGHT } from "@/lib/job/match";
import { analysisSchema, type Requirement } from "@/lib/job/schema";
import { sourceLines } from "@/lib/job/sources";
import { log } from "@/lib/log";
import { profileIds, type Profile } from "@/lib/profile/schema";
import type { Decided } from "./apply";
import { editedResume, orderKey, type Edits } from "./edits";

export type ScoredChange = Decided & {
  flag: string | null;
  /** The requirements this change makes clearer. */
  requirementIds: string[];
};

/**
 * The requirements as saved with a version: null for one made before scores,
 * and none when what is stored cannot be read.
 */
export function savedRequirements(
  stored: unknown,
  versionId: string,
): Requirement[] | null {
  if (stored === null) return null;
  const read = analysisSchema.shape.requirements.safeParse(stored);
  if (read.success) return read.data;
  log.warn("tailoring.requirements_unreadable", { versionId });
  return [];
}

type Scored = {
  requirements: readonly Requirement[];
  /** What the untailored resume already shows clearly. */
  shownIds: readonly string[];
  snapshot: Profile;
  changes: ScoredChange[];
  edits: Edits;
};

/**
 * The lines on the resume that still say what the profile or an accepted change
 * says. One the person wrote over is no longer proof of anything, so that an
 * edit never raises the score. Nor is one whose id the edits have given to
 * something else, which only a made-up request does.
 */
function standing(
  resume: Profile,
  snapshot: Profile,
  accepted: ScoredChange[],
  edits: Edits,
): Set<string> {
  const { summary } = edits;
  const reused = new Set([
    ...profileIds(Object.values(edits.added)),
    ...(summary && summary.id !== snapshot.summary?.id ? [summary.id] : []),
  ]);
  const before = sourceLines(snapshot);
  const rewrites = new Map(
    accepted
      .filter((change) => change.kind === "REWRITE")
      .map((change) => [change.targetId, change.after]),
  );

  return new Set(
    [...sourceLines(resume)]
      .filter(
        ([id, text]) =>
          !reused.has(id) &&
          (text === before.get(id) || text === rewrites.get(id)),
      )
      .map(([id]) => id),
  );
}

/** Whether the person's own order leaves the change's items as it put them. */
function inOrderStill(change: ScoredChange, edits: Edits): boolean {
  const key = orderKey(change);
  if (!Object.hasOwn(edits.order, key)) return true;
  const own = edits.order[key];
  const theirs = own.filter((id) => change.sourceIds.includes(id));
  const made = change.sourceIds.filter((id) => own.includes(id));
  return theirs.every((id, index) => id === made[index]);
}

/** Rounded down, as the match percentage is. Null when nothing is asked for. */
export function shownScore({
  requirements,
  shownIds,
  snapshot,
  changes,
  edits,
}: Scored): number | null {
  const accepted = changes.filter((change) => change.decision === "ACCEPTED");
  const resume = editedResume(snapshot, changes, edits);
  const lines = standing(resume, snapshot, accepted, edits);
  const shownText = sourceLines(resume);

  // A change counts only while the resume has what it made. For a new order,
  // that is the requirement's own lines among those it placed, if it placed any.
  const inUse = (change: ScoredChange, sourceIds: string[]) => {
    if (change.kind === "REWRITE") {
      return shownText.get(change.targetId) === change.after;
    }
    const own = change.sourceIds.filter((id) => sourceIds.includes(id));
    const placed = own.length > 0 ? own : change.sourceIds;
    return inOrderStill(change, edits) && placed.some((id) => lines.has(id));
  };
  const unflagged = accepted.filter((change) => !change.flag);

  let asked = 0;
  let shown = 0;
  for (const { id, importance, status, sourceIds } of requirements) {
    asked += WEIGHT[importance];
    const counts =
      status !== "missing" &&
      sourceIds.some((source) => lines.has(source)) &&
      (shownIds.includes(id) ||
        unflagged.some(
          (change) =>
            change.requirementIds.includes(id) && inUse(change, sourceIds),
        ));
    if (counts) shown += WEIGHT[importance];
  }
  return asked === 0 ? null : Math.floor((shown * 100) / asked);
}
