"use client";

import { useRouter } from "next/navigation";
import { useLayoutEffect, useState, useTransition } from "react";
import type { TailorResponse } from "@/app/api/jobs/[id]/tailor/route";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";
import { OWNER_HEADER } from "@/lib/profile/import-request";

type State =
  | { step: "idle" }
  | { step: "writing" }
  | { step: "done" }
  | { step: "failed"; error: string };

/** The work may still finish on the server, so do not invite a second try. */
const UNREACHED =
  "We lost touch with the server. Reload the page in a few minutes before trying again.";

type Props = { jobId: string; ownerId: string; again: boolean };

export function TailorButton({ jobId, ownerId, again }: Props) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [state, setState] = useState<State>({ step: "idle" });
  // Pending until the refreshed page is on screen.
  const [refreshing, startRefresh] = useTransition();
  const writing = state.step === "writing" || refreshing;

  // Pages are kept alive: a result is old news once the screen has been left.
  useLayoutEffect(
    () => () =>
      setState((current) =>
        current.step === "writing" ? current : { step: "idle" },
      ),
    [],
  );

  async function tailor() {
    setState({ step: "writing" });
    try {
      const response = await fetch(
        `/api/jobs/${encodeURIComponent(jobId)}/tailor`,
        { method: "POST", headers: { [OWNER_HEADER]: ownerId } },
      );
      const body = (await response.json()) as TailorResponse;
      if (!body.success) {
        return setState({ step: "failed", error: body.error });
      }
      startRefresh(() => {
        router.refresh();
        setState({ step: "done" });
      });
    } catch {
      setState({ step: "failed", error: UNREACHED });
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        type="button"
        // Reviewing is the main action once a version exists.
        variant={again ? "outline" : "default"}
        disabled={!hydrated || writing}
        focusableWhenDisabled={writing}
        onClick={() => void tailor()}
      >
        {again ? "Tailor again" : "Tailor my resume"}
      </Button>
      <p className="text-sm text-muted-foreground">
        Your profile, without contact details, and this post are sent to
        Anthropic.
      </p>
      <p role="status" className="text-sm text-muted-foreground">
        {writing ? "Writing your changes. This can take a few minutes." : null}
        {state.step === "done" && !refreshing ? "Tailoring finished." : null}
      </p>
      {state.step === "failed" ? (
        <p role="alert" className="border-l-4 border-foreground pl-3 text-sm">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}
