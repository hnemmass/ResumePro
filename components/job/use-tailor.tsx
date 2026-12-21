"use client";

import { useRouter } from "next/navigation";
import { useLayoutEffect, useState, useTransition } from "react";
import type { TailorResponse } from "@/app/api/jobs/[id]/tailor/route";
import { EstimatedProgress } from "@/components/estimated-progress";
import { OWNER_HEADER } from "@/lib/profile/import-request";

type State =
  | { step: "idle" }
  | { step: "writing" }
  | { step: "done" }
  | { step: "failed"; error: string };

/** The work may still finish on the server, so do not invite a second try. */
const UNREACHED =
  "We lost touch with the server. Reload the page in a few minutes before trying again.";

/** Writing and the fact check together, as usually measured. */
const USUAL_TAILOR_MS = 90_000;

const STAGES = [
  { from: 0, text: "Sending your profile and the post" },
  { from: 15, text: "Writing suggested changes" },
  { from: 70, text: "Checking each change against your profile" },
];

export type Tailoring = ReturnType<typeof useTailor>;

/**
 * Set as a new version arrives, so the screen drawn with it can say so and take
 * focus: the screen that asked is replaced and cannot.
 */
export const arrivedKey = (jobId: string) => `tailored:${jobId}`;

/** Asks for a new tailored version, then draws the page again with it. */
export function useTailor(jobId: string, ownerId: string) {
  const router = useRouter();
  const [state, setState] = useState<State>({ step: "idle" });
  // Pending until the refreshed page is on screen.
  const [refreshing, startRefresh] = useTransition();
  const writing = state.step === "writing" || refreshing;

  // Pages are kept alive: a result is old news once the screen has been left.
  useLayoutEffect(
    () => () =>
      setState((current) => (current.step === "writing" ? current : { step: "idle" })),
    [],
  );

  async function tailor() {
    setState({ step: "writing" });
    try {
      const response = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/tailor`, {
        method: "POST",
        headers: { [OWNER_HEADER]: ownerId },
      });
      const body = (await response.json()) as TailorResponse;
      if (!body.success) return setState({ step: "failed", error: body.error });
      try {
        sessionStorage.setItem(arrivedKey(jobId), "1");
      } catch {
        // Storage can be off; the new version still arrives, only unannounced.
      }
      startRefresh(() => {
        router.refresh();
        setState({ step: "done" });
      });
    } catch {
      setState({ step: "failed", error: UNREACHED });
    }
  }

  return { state, writing, tailor: () => void tailor() };
}

/** The wait and its outcome, where the person is looking. */
export function TailorProgress({ tailoring }: { tailoring: Tailoring }) {
  const { state, writing } = tailoring;

  return (
    <>
      {writing ? (
        <EstimatedProgress
          label="Writing your changes"
          expectedMs={USUAL_TAILOR_MS}
          stages={STAGES}
        />
      ) : null}
      <p role="status" className="text-sm text-muted-foreground">
        {state.step === "done" && !writing ? "Tailoring finished." : null}
      </p>
      {state.step === "failed" ? (
        <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      ) : null}
    </>
  );
}
