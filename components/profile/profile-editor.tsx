"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { saveProfileAction } from "@/app/profile/actions";
import { ResumePreview } from "@/components/resume-preview";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";
import { createAutosaver, type SaveState } from "@/lib/profile/autosave";
import type { Profile } from "@/lib/profile/schema";
import { CertificationsSection } from "./certifications-section";
import { ContactSection } from "./contact-section";
import { EducationSection } from "./education-section";
import { ExperienceSection } from "./experience-section";
import { LanguagesSection, SkillsSection } from "./line-sections";
import { ProfileProgress } from "./profile-progress";
import { ProjectsSection } from "./projects-section";

const STATUS_TEXT: Partial<Record<SaveState["status"], string>> = {
  unsaved: "Saving",
  saving: "Saving",
  saved: "Saved",
};

const VIEWS = [
  { value: "edit", label: "Edit" },
  { value: "preview", label: "Preview" },
] as const;

type View = (typeof VIEWS)[number]["value"];

export function ProfileEditor({
  initial,
  updatedAt,
}: {
  initial: Profile;
  updatedAt: string | null;
}) {
  const [profile, setProfile] = useState(initial);
  const [save, setSave] = useState<SaveState>({ status: "idle" });
  const [saver] = useState(() =>
    createAutosaver<Profile>({ version: updatedAt, save: saveProfileAction, onState: setSave }),
  );
  const hydrated = useHydrated();
  // Only matters below 900px, where there is room for one of the two.
  const [view, setView] = useState<View>("edit");
  const previewing = view === "preview";

  const change = (next: Profile) => {
    setProfile(next);
    saver.change(next);
  };

  // Runs when the screen is left: pages are kept alive, not removed.
  useLayoutEffect(() => () => saver.flush(), [saver]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (saver.hasUnsaved()) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saver]);

  return (
    <main className="mx-auto w-full max-w-[1200px] split:grid split:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
      <div className="flex min-w-0 flex-col gap-4 px-4 py-8 split:px-6">
        <div className="flex gap-2 split:hidden">
          {VIEWS.map(({ value, label }) => (
            <Button
              key={value}
              type="button"
              variant="outline"
              aria-pressed={view === value}
              className="aria-pressed:bg-accent"
              disabled={!hydrated}
              onClick={() => setView(value)}
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-title font-semibold">Your profile</h1>
          <span role="status" className="text-sm text-muted-foreground">
            {STATUS_TEXT[save.status]}
          </span>
        </div>
        {save.error ? (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-3 border-l-4 border-foreground pl-3 text-sm"
          >
            <p>
              <strong>Not saved.</strong> {save.error}
              {save.status === "conflict" ? " Copy anything you typed since first." : null}
            </p>
            {save.status === "failed" ? (
              <Button type="button" variant="outline" onClick={() => saver.flush()}>
                Try again
              </Button>
            ) : null}
            {save.status === "conflict" ? (
              <Button type="button" variant="outline" onClick={() => window.location.reload()}>
                Reload
              </Button>
            ) : null}
          </div>
        ) : null}
        {/* Hidden, not removed, so half-typed fields survive the switch. */}
        <div className={`flex-col gap-4 ${previewing ? "hidden split:flex" : "flex"}`}>
          <ProfileProgress profile={profile} />
          <fieldset disabled={!hydrated} className="flex min-w-0 flex-col gap-4">
            <ContactSection profile={profile} onChange={change} />
            <ExperienceSection
              jobs={profile.experience}
              onChange={(experience) => change({ ...profile, experience })}
            />
            <EducationSection
              education={profile.education}
              onChange={(education) => change({ ...profile, education })}
            />
            <SkillsSection
              skills={profile.skills}
              onChange={(skills) => change({ ...profile, skills })}
            />
            <ProjectsSection
              projects={profile.projects}
              onChange={(projects) => change({ ...profile, projects })}
            />
            <CertificationsSection
              certifications={profile.certifications}
              onChange={(certifications) => change({ ...profile, certifications })}
            />
            <LanguagesSection
              languages={profile.languages}
              onChange={(languages) => change({ ...profile, languages })}
            />
          </fieldset>
          {/* Opens with job input in Phase 3. */}
          <div className="flex flex-col items-start gap-1">
            <Button type="button" disabled>
              Add a job
            </Button>
            <p className="text-sm text-muted-foreground">
              Adding a job post isn&apos;t ready yet.
            </p>
          </div>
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
