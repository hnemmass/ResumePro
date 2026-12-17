/**
 * The profile as tailored: the snapshot with the accepted changes made to it.
 * The preview and the PDF draw this. The snapshot is only read.
 */

import type { Profile } from "@/lib/profile/schema";
import type { ProposedChange } from "./changes";

export type Decided = Pick<
  ProposedChange,
  "kind" | "targetId" | "after" | "sourceIds"
> & { decision: "PENDING" | "ACCEPTED" | "REJECTED" };

type Entry = { id: string; bullets: Profile["experience"][number]["bullets"] };

/** The listed items in the listed order. The rest are left out. */
function inOrder<T extends { id: string }>(
  items: T[],
  ids: string[] | undefined,
): T[] {
  if (!ids) return items;
  const byId = new Map(items.map((item) => [item.id, item]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

export function applyChanges(snapshot: Profile, changes: Decided[]): Profile {
  const accepted = changes.filter((change) => change.decision === "ACCEPTED");
  const rewrites = new Map(
    accepted
      .filter((change) => change.kind === "REWRITE")
      .map((change) => [change.targetId, change.after]),
  );
  const orders = new Map(
    accepted
      .filter((change) => change.kind !== "REWRITE")
      .map((change) => [`${change.kind} ${change.targetId}`, change.sourceIds]),
  );

  const rewritten = <T extends { id: string; text: string }>(line: T): T => {
    const text = rewrites.get(line.id);
    return text === undefined ? line : { ...line, text };
  };
  const tailored = <T extends Entry>(entry: T): T => ({
    ...entry,
    bullets: inOrder(entry.bullets, orders.get(`ORDER_BULLETS ${entry.id}`)).map(
      rewritten,
    ),
  });

  const { summary } = snapshot;
  const projects = inOrder(
    snapshot.projects,
    orders.get("ORDER_PROJECTS projects"),
  );

  return {
    ...snapshot,
    ...(summary && { summary: rewritten(summary) }),
    experience: snapshot.experience.map(tailored),
    skills: inOrder(snapshot.skills, orders.get("ORDER_SKILLS skills")),
    projects: projects.map(tailored),
  };
}
