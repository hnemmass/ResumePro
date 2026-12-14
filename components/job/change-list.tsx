import { useId } from "react";
import type { ReviewedChange } from "@/lib/tailoring/review";

const TEXT = "wrap-anywhere whitespace-pre-line";
const REMOVED = "rounded-md bg-removed-background px-2 py-1 text-removed";

/** Every word here is plain text: a model wrote it, so nothing is linked. */
function Change({ change }: { change: ReviewedChange }) {
  const id = useId();
  const { kind, heading, before, after, reason, sources, leftOut, flag } = change;

  return (
    <li
      aria-labelledby={id}
      className={`flex flex-col gap-2 rounded-lg border bg-card p-4 ${flag ? "border-l-4 border-l-foreground" : ""}`}
    >
      <h3 id={id} className="wrap-anywhere text-sm font-semibold">
        {heading}
      </h3>
      {flag ? (
        <p className="wrap-anywhere text-sm font-semibold">Check this: {flag}</p>
      ) : null}
      <div>
        <p className="text-sm text-muted-foreground">Before</p>
        <p className={`${TEXT} ${kind === "REWRITE" ? REMOVED : ""}`}>{before}</p>
      </div>
      <div>
        <p className="text-sm text-muted-foreground">After</p>
        <p className={TEXT}>{after}</p>
      </div>
      {leftOut.length > 0 ? (
        <div>
          <p className="text-sm text-muted-foreground">Left out</p>
          <p className={`${TEXT} ${REMOVED}`}>{leftOut.join("\n")}</p>
        </div>
      ) : null}
      <p className="wrap-anywhere text-sm">Why: {reason}</p>
      {sources.map((line, index) => (
        <p key={index} className="wrap-anywhere text-sm text-muted-foreground">
          From your profile: {line}
        </p>
      ))}
    </li>
  );
}

export function ChangeList({ changes }: { changes: ReviewedChange[] }) {
  const id = useId();

  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="font-semibold">
        Suggested changes
      </h2>
      {changes.length === 0 ? (
        <p>No changes suggested for this job.</p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Written by AI. Check every change before you use it. Your profile
            isn&apos;t changed.
          </p>
          <ul className="flex flex-col gap-2">
            {changes.map((change) => (
              <Change key={change.id} change={change} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
