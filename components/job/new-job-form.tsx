"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { analyzeJobAction } from "@/app/jobs/actions";
import { EstimatedProgress } from "@/components/estimated-progress";
import { StepBar } from "@/components/step-bar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useHydrated } from "@/components/use-hydrated";
import type { AnalysisAllowance } from "@/lib/job/allowance";
import { FREE_ANALYSIS_USED } from "@/lib/job/free-text";

/** A guess, not measured: it only sets how fast the estimate rises. */
const USUAL_COMPARE_MS = 15_000;

const STAGES = [
  { from: 0, text: "Sending the post" },
  { from: 20, text: "Reading what the post asks for" },
  { from: 60, text: "Comparing it with your profile" },
];

const UNREACHED = "We couldn't reach the server. Try again.";

function useNewJob(ownerId: string) {
  const router = useRouter();
  const [post, setPost] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  // A job analysed after the user had left, offered when they come back.
  const [waiting, setWaiting] = useState<string | null>(null);
  const isShown = useRef(true);

  // The cleanup runs when the screen is left: pages are kept alive, not removed.
  useLayoutEffect(() => {
    isShown.current = true;
    return () => {
      isShown.current = false;
      setError(null);
    };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (isPending) return;
    setError(null);
    setWaiting(null);
    setIsPending(true);
    try {
      // Both names are left empty, so they are read from the post.
      const input = { post, title: "", company: "" };
      const result = await analyzeJobAction(input, ownerId);
      if (result.status === "failed") return setError(result.error);
      // The page is kept alive, so the next job would open with this one.
      setPost("");
      // Never moved off another screen.
      if (isShown.current) router.push(`/jobs/${result.jobId}`);
      else setWaiting(result.jobId);
    } catch {
      setError(UNREACHED);
    } finally {
      setIsPending(false);
    }
  }

  return { post, setPost, error, waiting, isPending, submit };
}

const ALLOWANCE_NOTES: Record<AnalysisAllowance, string | null> = {
  paid: null,
  free: "Your first analysis is free. Tailoring comes with the paid plan.",
  used: FREE_ANALYSIS_USED,
};

type FieldProps = {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  allowance: AnalysisAllowance;
};

/** What is sent comes first, so it is read before the button is pressed. */
function PostField({ value, onChange, disabled, allowance }: FieldProps) {
  const id = useId();

  return (
    <>
      <p className="rounded-lg border border-primary/15 bg-tint p-4 text-sm">
        We compare the post with your profile, without its contact section. The
        job title and company are read from the post.{" "}
        <Link className="underline" href="/privacy">
          How we handle your data
        </Link>
      </p>
      {ALLOWANCE_NOTES[allowance] ? (
        <p
          className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
            allowance === "used" ? "bg-warning-soft text-warning" : "bg-accent text-primary"
          }`}
        >
          {ALLOWANCE_NOTES[allowance]}
        </p>
      ) : null}
      <div className="flex flex-col gap-1">
        <Label htmlFor={id}>Job post</Label>
        <Textarea
          id={id}
          placeholder="Paste the whole post"
          className="max-h-96 min-h-60"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    </>
  );
}

type Props = { ownerId: string; allowance: AnalysisAllowance };

// Stays mounted once the free analysis is used, as it may hold a link to it.
export function NewJobForm({ ownerId, allowance }: Props) {
  const hydrated = useHydrated();
  const { post, setPost, error, waiting, isPending, submit } = useNewJob(ownerId);

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-[592px] flex-1 flex-col gap-4 px-4 py-8">
        <h1 className="text-title font-semibold">
          {isPending ? "Comparing your profile" : "Paste the job post"}
        </h1>
        {/* Always here: a status added with its text in it is not read out. */}
        <p role="status" className="sr-only">
          {isPending ? "Comparing your profile with the post" : ""}
        </p>
        {/* Above the post, or the step bar could cover it on a phone. */}
        {error ? (
          <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
            {error}
          </p>
        ) : null}
        {isPending ? (
          <EstimatedProgress
            label="Comparing the post"
            expectedMs={USUAL_COMPARE_MS}
            stages={STAGES}
          />
        ) : (
          <PostField
            value={post}
            onChange={setPost}
            disabled={!hydrated}
            allowance={allowance}
          />
        )}
        {waiting ? (
          <Link href={`/jobs/${waiting}`} className="inline-flex min-h-11 items-center self-start underline">
            See the analysis
          </Link>
        ) : null}
      </main>
      <StepBar current="Job">
        {allowance === "used" ? (
          <Link
            data-slot="button"
            className={buttonVariants({ className: "w-full split:w-auto" })}
            href="/upgrade"
          >
            See the paid plan
          </Link>
        ) : (
          // Keeps the focus while it waits, for someone using a keyboard.
          <Button
            type="submit"
            className="w-full split:w-auto"
            disabled={!hydrated || isPending}
            focusableWhenDisabled={isPending}
          >
            Compare with my profile
          </Button>
        )}
      </StepBar>
    </form>
  );
}
