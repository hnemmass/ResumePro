"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { analyzeJobAction } from "@/app/jobs/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useHydrated } from "@/components/use-hydrated";
import type { AnalysisAllowance } from "@/lib/job/allowance";
import { FREE_ANALYSIS_USED } from "@/lib/job/free-text";
import { MAX_NAME } from "@/lib/profile/schema";

const EMPTY = { post: "", title: "", company: "" };
const UNREACHED = "We couldn't reach the server. Try again.";

function useNewJob(ownerId: string) {
  const router = useRouter();
  const [fields, setFields] = useState(EMPTY);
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
      const result = await analyzeJobAction(fields, ownerId);
      if (result.status === "failed") return setError(result.error);
      // The page is kept alive, so the next job would open with this one.
      setFields(EMPTY);
      // Never moved off another screen.
      if (isShown.current) router.push(`/jobs/${result.jobId}`);
      else setWaiting(result.jobId);
    } catch {
      setError(UNREACHED);
    } finally {
      setIsPending(false);
    }
  }

  const set = (name: keyof typeof EMPTY) => (value: string) =>
    setFields((current) => ({ ...current, [name]: value }));

  return { fields, set, error, waiting, isPending, submit };
}

type NameProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
};

function NameField({ label, value, onChange }: NameProps) {
  const id = useId();

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Label htmlFor={id}>{label} (optional)</Label>
      <Input
        id={id}
        autoComplete="off"
        maxLength={MAX_NAME}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

const ALLOWANCE_NOTES: Record<AnalysisAllowance, string | null> = {
  paid: null,
  free: "Your first analysis is free. Tailoring is paid, and isn't available yet.",
  used: FREE_ANALYSIS_USED,
};

type Props = { ownerId: string; allowance: AnalysisAllowance };

// Stays mounted once the free analysis is used, as it may hold a link to it.
export function NewJobForm({ ownerId, allowance }: Props) {
  const id = useId();
  const hydrated = useHydrated();
  const { fields, set, error, waiting, isPending, submit } = useNewJob(ownerId);

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Label htmlFor={id}>Job post</Label>
        <Textarea
          id={id}
          placeholder="Paste the whole post"
          className="max-h-96 min-h-48"
          value={fields.post}
          disabled={!hydrated || isPending}
          onChange={(event) => set("post")(event.target.value)}
        />
      </div>
      <NameField label="Job title" value={fields.title} onChange={set("title")} />
      <NameField label="Company" value={fields.company} onChange={set("company")} />
      {error ? (
        <p role="alert" className="border-l-4 border-foreground pl-3 text-sm">
          {error}
        </p>
      ) : null}
      {ALLOWANCE_NOTES[allowance] ? (
        <p className="text-sm">{ALLOWANCE_NOTES[allowance]}</p>
      ) : null}
      {/* Keeps the focus while it waits, for someone using a keyboard. */}
      <Button
        type="submit"
        disabled={!hydrated || isPending || allowance === "used"}
        focusableWhenDisabled={isPending}
      >
        Analyse job
      </Button>
      <p role="status" className="text-sm text-muted-foreground">
        {isPending ? "Reading the post" : ""}
      </p>
      {waiting ? (
        <Link href={`/jobs/${waiting}`} className="inline-flex min-h-11 items-center self-start underline">
          See the analysis
        </Link>
      ) : null}
      <p className="text-sm text-muted-foreground">
        The post and your profile, without its contact section, are sent to
        Anthropic to be compared.
      </p>
    </form>
  );
}
