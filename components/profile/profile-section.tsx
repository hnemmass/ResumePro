"use client";

import { ChevronDownIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

/** A part of the profile that stays closed, saying what it holds, until it is opened. */
export function ProfileSection({
  title,
  status,
  startOpen = false,
  children,
}: {
  title: string;
  status: string;
  startOpen?: boolean;
  children: ReactNode;
}) {
  // Read once: afterwards the person decides what is open.
  const [open] = useState(startOpen);

  return (
    <details open={open} className="group rounded-lg border bg-card px-4 open:border-primary/40">
      <summary className="flex min-h-11 cursor-pointer list-none scroll-mt-20 items-center gap-3 py-2 [&::-webkit-details-marker]:hidden">
        {/* Laying the row out hides the browser's own marker. */}
        <ChevronDownIcon
          aria-hidden
          className="size-4 shrink-0 -rotate-90 group-open:rotate-0"
        />
        <h2 className="font-semibold">{title}</h2>
        <span
          className={`ml-auto min-w-0 rounded-full px-2 py-0.5 text-right text-sm wrap-anywhere ${
            status === "Empty"
              ? "bg-warning-soft text-warning"
              : status === "Optional"
                ? "text-muted-foreground"
                : "bg-success-soft text-success"
          }`}
        >
          {status}
        </span>
      </summary>
      <div className="flex min-w-0 flex-col gap-3 pb-4">{children}</div>
    </details>
  );
}
