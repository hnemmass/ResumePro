"use client";

import { startTransition, useRef, useState } from "react";
import { setStatusAction } from "@/app/applications/actions";
import { useHydrated } from "@/components/use-hydrated";
import type { ApplicationStatus } from "@/lib/generated/prisma/enums";
import { STATUS_NAMES } from "@/lib/job/status";

type StatusSelectProps = {
  jobId: string;
  /** What the job is called, so each control has its own name. */
  name: string;
  status: ApplicationStatus;
  ownerId: string;
};

/** Where the application stands, in colour beside its name. */
const STATUS_TONE: Record<ApplicationStatus, string> = {
  DRAFT: "border-input bg-card",
  APPLIED: "border-primary/50 bg-accent text-primary",
  INTERVIEW: "border-warning/50 bg-warning-soft text-warning",
  OFFER: "border-success/50 bg-success-soft text-success",
  CLOSED: "border-input bg-muted text-muted-foreground",
};

const UNREACHABLE = "We couldn't save the status. Check your connection and try again.";

export function StatusSelect({ jobId, name, status, ownerId }: StatusSelectProps) {
  const hydrated = useHydrated();
  // Held only until saved, or while a save has failed: the saved one comes from the server.
  const [choice, setChoice] = useState<ApplicationStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Only the newest save may answer: an older one says nothing about this choice.
  const latest = useRef(0);

  async function save(next: ApplicationStatus) {
    const attempt = ++latest.current;
    setChoice(next);
    setError(null);
    const outcome = await setStatusAction(jobId, next, ownerId).catch(() => ({
      status: "failed" as const,
      error: UNREACHABLE,
    }));
    if (attempt !== latest.current) return;
    if (outcome.status === "failed") return setError(outcome.error);
    // Lands with the refreshed list, so the old status never shows in between.
    startTransition(() => setChoice(null));
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <select
        aria-label={`Status of ${name}`}
        className={`min-h-11 rounded-sm border px-2 text-base font-semibold md:text-sm [&>option]:bg-card [&>option]:text-foreground ${STATUS_TONE[choice ?? status]}`}
        disabled={!hydrated}
        value={choice ?? status}
        onChange={(event) => save(event.target.value as ApplicationStatus)}
      >
        {Object.entries(STATUS_NAMES).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      {error && choice ? (
        <div className="flex flex-wrap items-center justify-end gap-2 text-sm">
          <p role="alert">{error}</p>
          <button type="button" className="min-h-11 underline" onClick={() => save(choice)}>
            Try again
          </button>
        </div>
      ) : null}
    </div>
  );
}
