import Link from "next/link";
import { useId } from "react";
import { matchPercentage } from "@/lib/job/match";
import type { Requirement } from "@/lib/job/schema";

const STATUS = { met: "Met", missing: "Missing", unclear: "Unclear" };

const GROUPS = [
  { importance: "must", heading: "Must have" },
  { importance: "nice", heading: "Nice to have" },
] as const;

type Sources = ReadonlyMap<string, string>;

function Item({ claim, sources }: { claim: Requirement; sources: Sources }) {
  // A source may since have been removed from the profile.
  const lines = claim.sourceIds.flatMap((id) => sources.get(id) ?? []);

  return (
    <li
      className={`flex flex-col gap-1 rounded-lg border bg-card p-4 ${claim.status === "met" ? "" : "border-l-4 border-l-foreground"}`}
    >
      <p className="text-sm font-semibold">{STATUS[claim.status]}</p>
      <p className="wrap-anywhere">{claim.text}</p>
      {lines.map((line, index) => (
        <p key={index} className="wrap-anywhere text-sm text-muted-foreground">
          From your profile: {line}
        </p>
      ))}
      {claim.status === "met" ? null : (
        <Link href="/profile" className="inline-flex min-h-11 items-center self-start text-sm underline">
          Add it to your profile
        </Link>
      )}
    </li>
  );
}

function Group({
  heading,
  claims,
  sources,
}: {
  heading: string;
  claims: Requirement[];
  sources: Sources;
}) {
  const id = useId();

  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="font-semibold">
        {heading}
      </h2>
      <ul className="flex flex-col gap-2">
        {claims.map((claim) => (
          <Item key={claim.id} claim={claim} sources={sources} />
        ))}
      </ul>
    </section>
  );
}

export function Requirements({
  requirements,
  sources,
}: {
  requirements: Requirement[];
  sources: Sources;
}) {
  const match = matchPercentage(requirements);

  return (
    <>
      {match === null ? null : <p className="font-semibold">{match}% match</p>}
      {GROUPS.map(({ importance, heading }) => {
        const claims = requirements.filter((claim) => claim.importance === importance);
        if (claims.length === 0) return null;
        return (
          <Group key={importance} heading={heading} claims={claims} sources={sources} />
        );
      })}
    </>
  );
}
