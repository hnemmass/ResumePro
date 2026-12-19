"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { saveProfileAction } from "@/app/profile/actions";
import { AppBar, type AppLink } from "@/components/app-bar";
import { ResumePreview } from "@/components/resume-preview";
import { SampleResume } from "@/components/sample-resume";
import { SaveProblem } from "@/components/save-problem";
import { StepBar } from "@/components/step-bar";
import { Button, buttonVariants } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";
import { createAutosaver, type SaveState } from "@/lib/profile/autosave";
import { dropOtherWarnings, setCloseWarning } from "@/lib/profile/close-warning";
import { isBlankProfile } from "@/lib/profile/empty";
import type { Profile } from "@/lib/profile/schema";
import { CertificationsSection } from "./certifications-section";
import { ContactSection } from "./contact-section";
import { EducationSection } from "./education-section";
import { ExperienceSection } from "./experience-section";
import { ImportCard } from "./import-card";
import { LanguagesSection, SkillsSection } from "./line-sections";
import { ProfileProgress } from "./profile-progress";
import { ProjectsSection } from "./projects-section";

const STATUS_TEXT: Partial<Record<SaveState["status"], string>> = {
  unsaved: "Saving",
  saving: "Saving",
  saved: "Saved",
};

/** The first screen offers no other place to go but the account. */
const START_LINKS = [{ href: "/account", label: "Account" }] as const;

const VIEWS = [
  { value: "edit", label: "Edit" },
  { value: "preview", label: "Preview" },
] as const;

type View = (typeof VIEWS)[number]["value"];

export function ProfileEditor({
  ownerId,
  initial,
  updatedAt,
  email,
  links,
  canTailor,
}: {
  ownerId: string;
  email: string;
  links: readonly AppLink[];
  canTailor: boolean;
  initial: Profile;
  updatedAt: string | null;
}) {
  const [profile, setProfile] = useState(initial);
  // The preview may lag a moment, so typing stays quick in a long profile.
  const previewed = useDeferredValue(profile);
  const [save, setSave] = useState<SaveState>({ status: "idle" });
  const [saver] = useState(() =>
    createAutosaver<Profile>({
      version: updatedAt,
      save: (data, version, writer) => saveProfileAction(data, version, writer, ownerId),
      onState: setSave,
      onUnsavedChange: (unsaved) => setCloseWarning(ownerId, unsaved),
    }),
  );
  const hydrated = useHydrated();
  const router = useRouter();
  // Only matters below 900px, where there is room for one of the two.
  const [view, setView] = useState<View>("edit");
  const previewing = view === "preview";
  const [reading, setReading] = useState(false);
  const [imports, setImports] = useState(0);
  const [typing, setTyping] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  // A new person is asked for one thing: a file, or to say they will type.
  const start = updatedAt === null && !typing && isBlankProfile(profile);

  const typeInstead = () => {
    flushSync(() => setTyping(true));
    // The button is gone, so focus goes to what replaced the screen.
    heading.current?.focus();
  };

  const markReading = (next: boolean) => {
    setReading(next);
    // A read that is paid for is lost if the tab closes.
    setCloseWarning(`${ownerId}:import`, next);
  };

  // Nothing to protect until something has been stored or typed.
  const prepareImport = async () =>
    updatedAt === null && save.status === "idle" ? true : saver.saveNow(profile);

  const change = (next: Profile) => {
    // Once filled in, clearing every field must not bring the upload screen back.
    setTyping(true);
    setProfile(next);
    saver.change(next);
  };

  // The next screen reads the stored profile, so it is stored first.
  const saveThenAddJob = async (event: { preventDefault: () => void }) => {
    if (!saver.hasUnsaved()) return;
    event.preventDefault();
    // A failed save keeps the user here, with the message about it.
    if (await saver.saveNow(profile)) router.push("/jobs/new");
  };

  const load = (draft: Profile) => {
    change(draft);
    // Saved at once: the import has been paid for.
    saver.flush();
    // The sections start afresh, so none keeps text from the old profile.
    setImports((count) => count + 1);
  };

  useLayoutEffect(() => dropOtherWarnings(ownerId), [ownerId]);

  // The cleanup runs when the screen is left: pages are kept alive, not removed.
  useLayoutEffect(() => {
    // A phone may discard a tab in the background without asking.
    const saveWhenHidden = () => {
      if (document.visibilityState === "hidden") saver.flush();
    };
    document.addEventListener("visibilitychange", saveWhenHidden);
    return () => {
      document.removeEventListener("visibilitychange", saveWhenHidden);
      saver.flush();
    };
  }, [saver]);

  return (
    <>
      <AppBar email={start ? undefined : email} links={start ? START_LINKS : links} />
      <main
        className={`mx-auto w-full ${
          start
            ? "flex-1 split:grid-cols-2 split:items-start"
            : "split:grid-cols-[minmax(0,1fr)_minmax(0,420px)]"
        } max-w-[1200px] split:grid`}
      >
        <div className="flex min-w-0 flex-col gap-4 px-4 py-8 split:px-6">
          {start ? (
            <h1 className="text-title font-semibold">
              {reading ? "Reading your resume" : "Start with the resume you have"}
            </h1>
          ) : (
            /* Stays in view, so "Not saved" is seen from anywhere in the form. */
            <div className="sticky top-0 z-10 -my-2 flex flex-col gap-4 bg-background py-2">
              <div className="flex gap-2 split:hidden">
                {VIEWS.map(({ value, label }) => (
                  <Button
                    key={value}
                    type="button"
                    variant="outline"
                    aria-pressed={view === value}
                    className="aria-pressed:bg-accent"
                    // Hiding the card would silence its progress and result.
                    disabled={!hydrated || (reading && value === "preview")}
                    onClick={() => setView(value)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 ref={heading} tabIndex={-1} className="text-title font-semibold">
                  Your profile
                </h1>
                <span role="status" className="text-sm text-muted-foreground">
                  {save.error ? "Not saved" : STATUS_TEXT[save.status]}
                </span>
              </div>
            </div>
          )}
          <SaveProblem save={save} onRetry={() => saver.flush()} />
          {/* Hidden, not removed, so half-typed fields survive the switch. */}
          <div className={`flex-col gap-4 ${previewing ? "hidden split:flex" : "flex"}`}>
            <ImportCard
              ownerId={ownerId}
              prepare={prepareImport}
              hasContent={!isBlankProfile(profile)}
              disabled={!hydrated || save.status === "conflict"}
              onImported={load}
              onReadingChange={markReading}
              start={start}
            />
            {start ? null : <ProfileProgress profile={profile} />}
            {start ? null : (
              <>
                {/* Locked while a file is read, so nothing typed is then replaced. */}
                <fieldset
                  key={imports}
                  disabled={!hydrated || reading}
                  className="flex min-w-0 flex-col gap-4"
                >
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
                <Link
                  href="/jobs/new"
                  data-slot="button"
                  className={buttonVariants({ className: "self-start" })}
                  onNavigate={(event) => void saveThenAddJob(event)}
                >
                  Add a job
                </Link>
              </>
            )}
            {start && !reading ? (
              <Button
                type="button"
                variant="link"
                className="self-center text-foreground underline"
                disabled={!hydrated}
                onClick={typeInstead}
              >
                I don&apos;t have a PDF, I&apos;ll type it
              </Button>
            ) : null}
          </div>
        </div>
        {start ? (
          <aside aria-label="Example" className="min-w-0 px-4 pb-8 split:px-6 split:py-8">
            <SampleResume />
            {canTailor ? null : (
              <p className="mt-3 text-sm text-muted-foreground">
                This is an example. Suggested changes aren&apos;t available yet.
              </p>
            )}
          </aside>
        ) : (
          <aside
            aria-label="Resume preview"
            className={`min-w-0 px-4 pb-8 split:border-l split:px-6 split:py-8 ${previewing ? "" : "hidden split:block"}`}
          >
            <div className="split:sticky split:top-4 split:max-h-[calc(100dvh-2rem)] split:overflow-y-auto">
              <ResumePreview profile={previewed} />
            </div>
          </aside>
        )}
      </main>
      {start ? <StepBar current="Profile" /> : null}
    </>
  );
}
