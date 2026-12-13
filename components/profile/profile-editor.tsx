"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { saveProfileAction } from "@/app/profile/actions";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";
import { createAutosaver, type SaveState } from "@/lib/profile/autosave";
import type { Profile } from "@/lib/profile/schema";
import { ContactSection } from "./contact-section";
import { ExperienceSection } from "./experience-section";

const STATUS_TEXT: Partial<Record<SaveState["status"], string>> = {
  unsaved: "Saving",
  saving: "Saving",
  saved: "Saved",
};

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
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-8">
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
      <fieldset disabled={!hydrated} className="flex min-w-0 flex-col gap-4">
        <ContactSection profile={profile} onChange={change} />
        <ExperienceSection
          jobs={profile.experience}
          onChange={(experience) => change({ ...profile, experience })}
        />
      </fieldset>
    </main>
  );
}
