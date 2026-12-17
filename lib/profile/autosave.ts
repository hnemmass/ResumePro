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
  /** Data saved somewhere else has been taken up, and replaces what is here. */
  onAdopt?: (data: T) => void;
  onUnsavedChange?: (unsaved: boolean) => void;
  /** What to say when the server could not be reached. */
  failedMessage?: string;
};

export function createAutosaver<T>({
  version,
  save,
  onState,
  onAdopt,
  onUnsavedChange,
  failedMessage = FAILED,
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
  let inFlight = Promise.resolve();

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
      void start();
    }, SAVE_DELAY_MS);
  };

  /** Runs what is waiting, or hands back the run already going. */
  function start(): Promise<void> {
    if (!saving && !conflicted && waiting) inFlight = run();
    return inFlight;
  }

  async function send(data: T): Promise<SaveOutcome> {
    try {
      writerId ??= crypto.randomUUID();
      attempts += 1;
      const writer = { id: writerId, seq: attempts };
      // A reply can be missing if the action was cut off.
      return (await save(data, currentVersion, writer)) ?? { status: "failed", error: failedMessage };
    } catch {
      return { status: "failed", error: failedMessage };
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

  function change(data: T) {
    waiting = { data };
    setUnsaved(true);
    if (conflicted) return;
    if (!saving) report("unsaved");
    schedule();
  }

  return {
    change,
    /** Saves now: on retry, and when the screen is left. */
    flush() {
      cancelTimer();
      void start();
    },
    /** Saves `data` even if unchanged, and tells whether it is now stored. */
    async saveNow(data: T): Promise<boolean> {
      change(data);
      cancelTimer();
      if (saving) await inFlight;
      await start();
      return failure === undefined;
    },
    hasUnsaved: () => saving || waiting !== null,
    /**
     * Takes up a newer version saved somewhere else, and tells whether it did.
     * Never while something here is unsaved: that save must report a conflict.
     */
    adopt(version: string | null, data: T): boolean {
      const newer = version !== null && version > (currentVersion ?? "");
      if (!newer || saving || waiting !== null) return false;
      currentVersion = version;
      onAdopt?.(data);
      return true;
    },
  };
}
