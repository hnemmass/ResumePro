"use client";

import { useEffect, useRef, useState } from "react";
import { estimatePercent } from "@/lib/progress/estimate";

const TICK_MS = 500;

export type Stage = { from: number; text: string };

type Props = {
  label: string;
  /** How long the work usually takes. */
  expectedMs: number;
  /** In rising order, the first from 0. */
  stages: readonly Stage[];
};

/** A large percentage and a bar, both guessed from the time passed. */
export function EstimatedProgress({ label, expectedMs, stages }: Props) {
  const [percent, setPercent] = useState(0);

  // Kept when the effect runs again, or the bar would fall back on return.
  const startedAt = useRef<number>(null);

  useEffect(() => {
    const started = (startedAt.current ??= performance.now());
    const timer = setInterval(
      () => setPercent(estimatePercent(performance.now() - started, expectedMs)),
      TICK_MS,
    );
    return () => clearInterval(timer);
  }, [expectedMs]);

  return (
    <div className="flex w-full flex-col gap-2">
      <p className="text-title font-bold">{percent}%</p>
      <progress
        aria-label={label}
        className="h-3 w-full appearance-none overflow-hidden rounded-full bg-border [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-primary"
        value={percent}
        max={100}
      />
      <p className="text-sm text-muted-foreground">
        Estimated. It reaches 100% only when the result is here.
      </p>
      {/* Read out as it changes; the number would be too much. */}
      <p aria-live="polite">{stages.findLast(({ from }) => percent >= from)?.text}</p>
    </div>
  );
}
