/** Saves as the person types: after a pause, one save at a time. */

export const SAVE_DELAY_MS = 800;

const FAILED = "We couldn't save your profile. Check your connection and try again.";

type Problem = "conflict" | "invalid" | "failed" | "signed-out";

export type SaveOutcome =
  | { status: "saved"; updatedAt: string }
  | { status: Problem; error: string };

export type SaveState = {
  status: "idle" | "unsaved" | "saving" | "saved" | Problem;
  /** What stopped the last save, and why; both stay until a save succeeds. */
  problem?: Problem;
  error?: string;
};

/** Lets the server recognise this editor's own save after a lost reply. */
export type Writer = { id: string; seq: number };

type Options<T> = {
  /** The version the editor loaded; `null` when there was no profile yet. */
  version: string | null;
  save: (data: T, version: string | null, writer: Writer) => Promise<SaveOutcome | undefined>;
  onState: (state: SaveState) => void;
  onUnsavedChange?: (unsaved: boolean) => void;
};

export function createAutosaver<T>({
  version,
  save,
  onState,
  onUnsavedChange,
}: Options<T>) {
  let currentVersion = version;
  let waiting: { data: T } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let saving = false;
  let conflicted = false;
  let unsaved = false;
  let failure: { problem: Problem; error: string } | undefined;
  // Made on first use: the server renders this too.
  let writerId: string | undefined;
  let attempts = 0;

  const setUnsaved = (next: boolean) => {
    if (next === unsaved) return;
    unsaved = next;
    onUnsavedChange?.(next);
  };

  const report = (status: SaveState["status"]) =>
    onState({ status, ...failure });

  const cancelTimer = () => {
    clearTimeout(timer);
    timer = undefined;
  };

  const schedule = () => {
    cancelTimer();
    timer = setTimeout(() => {
      timer = undefined;
      void run();
    }, SAVE_DELAY_MS);
  };

  async function send(data: T): Promise<SaveOutcome> {
    try {
      writerId ??= crypto.randomUUID();
      attempts += 1;
      const writer = { id: writerId, seq: attempts };
      // A reply can be missing if the action was cut off.
      return (await save(data, currentVersion, writer)) ?? { status: "failed", error: FAILED };
    } catch {
      return { status: "failed", error: FAILED };
    }
  }

  async function run(): Promise<void> {
    if (saving || conflicted || !waiting) return;
    const { data } = waiting;
    waiting = null;
    saving = true;
    report("saving");
    const outcome = await send(data);
    saving = false;

    if (outcome.status === "saved") {
      currentVersion = outcome.updatedAt;
      failure = undefined;
      if (!waiting) {
        setUnsaved(false);
        return report("saved");
      }
      // Still typing: the running timer will save.
      if (timer) return report("unsaved");
      return run();
    }

    // Newer text, if any, replaces the text that was not saved.
    waiting ??= { data };
    conflicted = outcome.status === "conflict";
    if (conflicted) cancelTimer();
    failure = { problem: outcome.status, error: outcome.error };
    report(outcome.status);
  }

  return {
    change(data: T) {
      waiting = { data };
      setUnsaved(true);
      if (conflicted) return;
      if (!saving) report("unsaved");
      schedule();
    },
    /** Saves now: on retry, and when the screen is left. */
    flush() {
      cancelTimer();
      void run();
    },
    hasUnsaved: () => saving || waiting !== null,
  };
}
