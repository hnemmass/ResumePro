import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { saveEditsAction } from "@/app/jobs/[id]/review/actions";
import { createAutosaver, type SaveState } from "@/lib/profile/autosave";
import { dropOtherWarnings, setCloseWarning } from "@/lib/profile/close-warning";
import type { Profile } from "@/lib/profile/schema";
import { applyEdits, recordEdit, type Edits } from "@/lib/tailoring/edits";

const FAILED = "We couldn't save your edits. Check your connection and try again.";

type Options = {
  jobId: string;
  resumeId: string;
  ownerId: string;
  /** The resume with the accepted changes, before the given edits. */
  baseFor: (edits: Edits) => Profile;
  initial: Edits;
  /** When the loaded edits were saved; `null` when there are none. */
  version: string | null;
};

/** The person's edits to one version, saved as they type. */
export function useResumeEdits({ jobId, resumeId, ownerId, baseFor, initial, version }: Options) {
  const [edits, setEdits] = useState(initial);
  const [save, setSave] = useState<SaveState>({ status: "idle" });
  /** Goes up when edits from elsewhere replace these, so the fields restart. */
  const [revision, setRevision] = useState(0);
  const warningKey = `${ownerId}:edits:${jobId}`;
  const [saver] = useState(() =>
    createAutosaver<Edits>({
      version,
      save: (data, expected, writer) =>
        saveEditsAction(resumeId, data, expected, writer, ownerId),
      onState: setSave,
      onAdopt: (data) => {
        setEdits(data);
        setRevision((count) => count + 1);
      },
      onUnsavedChange: (unsaved) => setCloseWarning(warningKey, unsaved),
      failedMessage: FAILED,
    }),
  );
  const shown = useMemo(() => applyEdits(baseFor(edits), edits), [baseFor, edits]);
  // Edits saved in another tab, or on another device.
  useEffect(() => {
    saver.adopt(version, initial);
  }, [saver, version, initial]);

  // The cleanup runs when the screen is left: pages are kept alive, not removed.
  useLayoutEffect(() => {
    dropOtherWarnings(ownerId);
    // A version this one replaced can no longer be saved.
    if (!saver.hasUnsaved()) setCloseWarning(warningKey, false);
    // A phone may discard a tab in the background without asking.
    const saveWhenHidden = () => {
      if (document.visibilityState === "hidden") saver.flush();
    };
    document.addEventListener("visibilitychange", saveWhenHidden);
    return () => {
      document.removeEventListener("visibilitychange", saveWhenHidden);
      saver.flush();
    };
  }, [saver, ownerId, warningKey]);

  /** Takes the resume as the person now has it, and keeps what they changed. */
  function change(next: Profile) {
    const recorded = recordEdit(edits, shown, next);
    setEdits(recorded);
    saver.change(recorded);
  }

  return { edits, shown, save, revision, change, retry: () => saver.flush() };
}
