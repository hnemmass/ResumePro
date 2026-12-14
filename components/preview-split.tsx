"use client";

import { useState, type ReactNode } from "react";
import { ResumePreview } from "@/components/resume-preview";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";
import type { Profile } from "@/lib/profile/schema";

type Props = {
  /** Names the left side on the switch below 900px. */
  workLabel: string;
  profile: Profile;
  children: ReactNode;
};

/** Work on the left, the resume on the right; one at a time below 900px. */
export function PreviewSplit({ workLabel, profile, children }: Props) {
  const hydrated = useHydrated();
  const [previewing, setPreviewing] = useState(false);
  const views = [
    { label: workLabel, preview: false },
    { label: "Preview", preview: true },
  ];

  return (
    <main className="mx-auto w-full max-w-[1200px] split:grid split:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
      <div className="flex min-w-0 flex-col gap-4 px-4 py-8 split:px-6">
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
        className={`min-w-0 px-4 pb-8 split:border-l split:px-6 split:py-8 ${previewing ? "" : "hidden split:block"}`}
      >
        <div className="split:sticky split:top-4 split:max-h-[calc(100dvh-2rem)] split:overflow-y-auto">
          <ResumePreview profile={profile} />
        </div>
      </aside>
    </main>
  );
}
