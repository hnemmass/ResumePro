/** Saves as the person types: after a pause, one save at a time. */

export const SAVE_DELAY_MS = 800;

const FAILED = "We couldn't save your profile. Check your connection and try again.";

export type SaveOutcome =
  | { status: "saved"; updatedAt: string }
  | { status: "conflict" | "invalid" | "failed"; error: string };

export type SaveState = {
  status: "idle" | "unsaved" | "saving" | "saved" | "conflict" | "invalid" | "failed";
  error?: string;
};

type Options<T> = {
  /** The version the editor loaded; `null` when there was no profile yet. */
  version: string | null;
  save: (data: T, version: string | null) => Promise<SaveOutcome | undefined>;
  onState: (state: SaveState) => void;
};

export function createAutosaver<T>({ version, save, onState }: Options<T>) {
  let currentVersion = version;
  let waiting: { data: T } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let saving = false;
  let conflicted = false;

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
      // A server action that redirects, such as to sign-in, resolves to nothing.
      return (await save(data, currentVersion)) ?? { status: "failed", error: FAILED };
    } catch {
      return { status: "failed", error: FAILED };
    }
  }

  async function run(): Promise<void> {
    if (saving || conflicted || !waiting) return;
    const { data } = waiting;
    waiting = null;
    saving = true;
    onState({ status: "saving" });
    const outcome = await send(data);
    saving = false;

    if (outcome.status === "saved") {
      currentVersion = outcome.updatedAt;
      if (!waiting) return onState({ status: "saved" });
      // Still typing: the running timer will save.
      if (timer) return onState({ status: "unsaved" });
      return run();
    }

    // Newer text, if any, replaces the text that was not saved.
    waiting ??= { data };
    conflicted = outcome.status === "conflict";
    if (conflicted) cancelTimer();
    onState({ status: outcome.status, error: outcome.error });
  }

  return {
    change(data: T) {
      waiting = { data };
      if (conflicted) return;
      if (!saving) onState({ status: "unsaved" });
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
