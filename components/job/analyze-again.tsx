"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useState } from "react";
import { reanalyzeJobAction } from "@/app/jobs/actions";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";
import type { AnalysisAllowance } from "@/lib/job/allowance";
import { FREE_ANALYSIS_USED } from "@/lib/job/free-text";

type State =
  | { step: "idle" }
  | { step: "reading" }
  | { step: "done" }
  | { step: "failed"; error: string };

const UNREACHED = "We couldn't reach the server. Try again.";

const ALLOWANCE_NOTES: Record<AnalysisAllowance, string | null> = {
  paid: null,
  free: "Analysing again uses your one free analysis.",
  used: FREE_ANALYSIS_USED,
};

type Props = { jobId: string; ownerId: string; allowance: AnalysisAllowance };

export function AnalyzeAgain({ jobId, ownerId, allowance }: Props) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [state, setState] = useState<State>({ step: "idle" });

  // Pages are kept alive: a result is old news once the screen has been left.
  useLayoutEffect(
    () => () =>
      setState((current) =>
        current.step === "reading" ? current : { step: "idle" },
      ),
    [],
  );

  async function analyse() {
    setState({ step: "reading" });
    try {
      const result = await reanalyzeJobAction(jobId, ownerId);
      if (result.status === "failed") {
        return setState({ step: "failed", error: result.error });
      }
      router.refresh();
      setState({ step: "done" });
    } catch {
      setState({ step: "failed", error: UNREACHED });
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        type="button"
        variant="outline"
        disabled={!hydrated || state.step === "reading" || allowance === "used"}
        focusableWhenDisabled={state.step === "reading" || state.step === "done"}
        onClick={() => void analyse()}
      >
        Analyse again
      </Button>
      {ALLOWANCE_NOTES[allowance] ? (
        <p className="text-sm">{ALLOWANCE_NOTES[allowance]}</p>
      ) : null}
      {allowance === "used" ? (
        <Link href="/upgrade" className="inline-flex min-h-11 items-center text-sm underline">
          See the paid plan
        </Link>
      ) : null}
      <p role="status" className="text-sm text-muted-foreground">
        {state.step === "reading" ? "Reading the post" : null}
        {state.step === "done" ? "Updated from your profile." : null}
      </p>
      {state.step === "failed" ? (
        <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}
