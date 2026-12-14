"use client";

import { useRouter } from "next/navigation";
import { useLayoutEffect, useState } from "react";
import { reanalyzeJobAction } from "@/app/jobs/actions";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";

type State =
  | { step: "idle" }
  | { step: "reading" }
  | { step: "done" }
  | { step: "failed"; error: string };

const UNREACHED = "We couldn't reach the server. Try again.";

export function AnalyzeAgain({ jobId, ownerId }: { jobId: string; ownerId: string }) {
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
        disabled={!hydrated || state.step === "reading"}
        focusableWhenDisabled={state.step === "reading"}
        onClick={() => void analyse()}
      >
        Analyse again
      </Button>
      <p role="status" className="text-sm text-muted-foreground">
        {state.step === "reading" ? "Reading the post" : null}
        {state.step === "done" ? "Updated from your profile." : null}
      </p>
      {state.step === "failed" ? (
        <p role="alert" className="border-l-4 border-foreground pl-3 text-sm">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}
