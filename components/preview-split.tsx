"use client";

import { useState, type ReactNode } from "react";
import { ResumePreview } from "@/components/resume-preview";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";
import type { Profile } from "@/lib/profile/schema";
import type { PageMark } from "@/lib/tailoring/marks";

type Props = {
  /** Names the work side on the switch below 900px. */
  workLabel: string;
  profile: Profile;
  children: ReactNode;
  /** Set by a screen that has to bring its work side back into view. */
  previewing?: boolean;
  onPreviewingChange?: (previewing: boolean) => void;
  /** Suggested changes, marked on the page where they fall. */
  marks?: ReadonlyMap<string, PageMark>;
  onMark?: (changeId: string) => void;
};

/**
 * The page large on the left, the work beside it, like notes in a margin.
 * One at a time below 900px.
 */
export function PreviewSplit({
  workLabel,
  profile,
  children,
  previewing: controlled,
  onPreviewingChange,
  marks,
  onMark,
}: Props) {
  const hydrated = useHydrated();
  const [own, setOwn] = useState(false);
  const previewing = controlled ?? own;
  const setPreviewing = (value: boolean) => {
    setOwn(value);
    onPreviewingChange?.(value);
  };
  const views = [
    { label: workLabel, preview: false },
    { label: "Preview", preview: true },
  ];

  return (
    <main className="mx-auto w-full max-w-[1200px] flex-1 split:grid split:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] split:items-start">
      {/* First in the page for the keyboard, and on the right from 900px. */}
      <div className="flex min-w-0 flex-col gap-4 px-4 py-8 split:order-last split:px-6">
        <div className="flex gap-2 split:hidden">
          {views.map(({ label, preview }) => (
            <Button
              key={label}
              type="button"
              variant="outline"
              aria-pressed={previewing === preview}
              className="aria-pressed:bg-accent"
              disabled={!hydrated}
              onClick={() => setPreviewing(preview)}
            >
              {label}
            </Button>
          ))}
        </div>
        {/* Hidden, not removed, so typed text survives the switch. */}
        <div className={`flex-col gap-4 ${previewing ? "hidden split:flex" : "flex"}`}>
          {children}
        </div>
      </div>
      <aside
        aria-label="Resume preview"
        className={`min-w-0 px-4 pb-8 split:self-stretch split:border-r split:px-6 split:py-8 ${previewing ? "" : "hidden split:block"}`}
      >
        {/* Ends above the step bar. Focusable, so the keyboard can scroll it. */}
        <div
          role="group"
          aria-label="Pages"
          tabIndex={0}
          className="split:sticky split:top-4 split:max-h-[calc(100dvh-7rem)] split:overflow-y-auto"
        >
          <ResumePreview profile={profile} large marks={marks} onMark={onMark} />
        </div>
      </aside>
    </main>
  );
}
