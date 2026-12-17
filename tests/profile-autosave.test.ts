import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  createAutosaver,
  SAVE_DELAY_MS,
  type SaveOutcome,
  type SaveState,
} from "@/lib/profile/autosave";

const saved = (updatedAt: string): SaveOutcome => ({ status: "saved", updatedAt });

/** A save that stays in flight until the test answers it. */
function setup(initialVersion: string | null = null) {
  const calls: { data: string; version: string | null }[] = [];
  const answers: ((outcome: SaveOutcome | Error | undefined) => void)[] = [];
  const states: SaveState[] = [];
  const writers: { id: string; seq: number }[] = [];
  const warnings: boolean[] = [];
  const saver = createAutosaver<string>({
    version: initialVersion,
    onState: (state) => states.push(state),
    onUnsavedChange: (unsaved) => warnings.push(unsaved),
    save: (data, version, writer) => {
      writers.push(writer);
      calls.push({ data, version });
      return new Promise((resolve, reject) => {
        answers.push((outcome) =>
          outcome instanceof Error ? reject(outcome) : resolve(outcome),
        );
      });
    },
  });
  const answer = async (outcome: SaveOutcome | Error | undefined) => {
    answers.shift()?.(outcome);
    await vi.advanceTimersByTimeAsync(0);
  };
  const wait = (ms = SAVE_DELAY_MS) => vi.advanceTimersByTimeAsync(ms);
  const status = () => states.at(-1)?.status;

  return { saver, calls, answer, wait, status, states, writers, warnings };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("autosave", () => {
  test("saves once, about 800 ms after typing stops", async () => {
    const { saver, calls, wait } = setup();

    saver.change("S");
    await wait(500);
    saver.change("Sam");
    await wait(SAVE_DELAY_MS - 1);
    expect(calls).toEqual([]);
    await wait(1);

    expect(calls).toEqual([{ data: "Sam", version: null }]);
  });

  test("reports unsaved, then saving, then saved", async () => {
    const { saver, answer, wait, states } = setup();

    saver.change("Sam");
    await wait();
    await answer(saved("v1"));

    expect(states.map((state) => state.status)).toEqual(["unsaved", "saving", "saved"]);
    expect(saver.hasUnsaved()).toBe(false);
  });

  test("sends the version returned by the save before", async () => {
    const { saver, calls, answer, wait } = setup("v0");

    saver.change("a");
    await wait();
    await answer(saved("v1"));
    saver.change("b");
    await wait();

    expect(calls.map((call) => call.version)).toEqual(["v0", "v1"]);
  });

  test("runs one save at a time and then saves what was typed meanwhile", async () => {
    const { saver, calls, answer, wait, status } = setup();

    saver.change("a");
    await wait();
    saver.change("ab");
    await wait();
    expect(calls).toHaveLength(1);
    await answer(saved("v1"));

    expect(calls[1]).toEqual({ data: "ab", version: "v1" });
    expect(status()).toBe("saving");
    expect(saver.hasUnsaved()).toBe(true);
  });

  test("keeps the delay when typing continues as a save finishes", async () => {
    const { saver, calls, answer, wait, status } = setup();

    saver.change("a");
    await wait();
    saver.change("ab");
    await answer(saved("v1"));
    expect(calls).toHaveLength(1);
    expect(status()).toBe("unsaved");
    await wait();

    expect(calls[1]).toEqual({ data: "ab", version: "v1" });
  });

  test.each([
    ["a failed reply", { status: "failed", error: "Try again." } as const],
    ["a network error", new Error("offline")],
    ["no reply", undefined],
  ])("keeps the text after %s and saves it on retry", async (_name, outcome) => {
    const { saver, calls, answer, wait, status, states } = setup("v0");

    saver.change("Sam");
    await wait();
    await answer(outcome);
    expect(status()).toBe("failed");
    expect(states.at(-1)?.error).toBeTruthy();
    expect(saver.hasUnsaved()).toBe(true);
    await wait();
    expect(calls).toHaveLength(1);

    saver.flush();
    await answer(saved("v1"));

    expect(calls[1]).toEqual({ data: "Sam", version: "v0" });
    expect(status()).toBe("saved");
  });

  test("shows why a profile was refused and saves the next edit", async () => {
    const { saver, calls, answer, wait, states } = setup();

    saver.change("too long");
    await wait();
    await answer({ status: "invalid", error: "Too long." });
    expect(states.at(-1)).toEqual({
      status: "invalid",
      problem: "invalid",
      error: "Too long.",
    });
    saver.change("short");
    await wait();

    expect(calls.map((call) => call.data)).toEqual(["too long", "short"]);
  });

  test("stops saving once another tab has saved", async () => {
    const { saver, calls, answer, wait, status, states } = setup("v0");

    saver.change("a");
    await wait();
    await answer({ status: "conflict", error: "Changed elsewhere." });
    saver.change("ab");
    await wait();
    saver.flush();

    expect(calls).toHaveLength(1);
    expect(status()).toBe("conflict");
    expect(states.at(-1)?.error).toBe("Changed elsewhere.");
    expect(saver.hasUnsaved()).toBe(true);
  });

  test("flush saves at once, and does nothing without changes", async () => {
    const { saver, calls, wait } = setup();

    saver.flush();
    expect(calls).toEqual([]);
    saver.change("Sam");
    saver.flush();

    expect(calls).toHaveLength(1);
    await wait();
    expect(calls).toHaveLength(1);
  });

  test("warns about closing only while something is not saved", async () => {
    const { saver, answer, wait, warnings } = setup();

    saver.change("a");
    saver.change("ab");
    expect(warnings).toEqual([true]);
    await wait();
    await answer(new Error("offline"));
    expect(warnings).toEqual([true]);
    saver.flush();
    await answer(saved("v1"));

    expect(warnings).toEqual([true, false]);
  });

  test("keeps showing why nothing is saved until a save succeeds", async () => {
    const { saver, answer, wait, states } = setup();

    saver.change("a");
    await wait();
    await answer({ status: "failed", error: "Try again." });
    saver.change("ab");
    expect(states.at(-1)).toEqual({
      status: "unsaved",
      problem: "failed",
      error: "Try again.",
    });
    await wait();
    expect(states.at(-1)).toEqual({
      status: "saving",
      problem: "failed",
      error: "Try again.",
    });
    await answer(saved("v1"));

    expect(states.at(-1)).toEqual({ status: "saved" });
  });

  test("names itself and numbers each attempt", async () => {
    const { saver, answer, wait, writers } = setup();

    saver.change("a");
    await wait();
    await answer(new Error("offline"));
    saver.flush();
    await answer(saved("v1"));

    expect(writers.map((writer) => writer.seq)).toEqual([1, 2]);
    expect(writers[0].id).toBeTruthy();
    expect(writers[1].id).toBe(writers[0].id);
  });
});

describe("saving at once, before something replaces the text", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test("saves even with nothing waiting, and says it worked", async () => {
    const { saver, calls, answer } = setup("v1");

    const done = saver.saveNow("as it is");
    await answer(saved("v2"));

    await expect(done).resolves.toBe(true);
    expect(calls).toEqual([{ data: "as it is", version: "v1" }]);
  });

  test("waits for the save in flight, then saves the newest text", async () => {
    const { saver, calls, answer, wait } = setup("v1");
    saver.change("first");
    await wait();

    const done = saver.saveNow("second");
    await answer(saved("v2"));
    await answer(saved("v3"));

    await expect(done).resolves.toBe(true);
    expect(calls.map((call) => call.data)).toEqual(["first", "second"]);
  });

  test.each(["conflict", "failed"] as const)("says no after a %s", async (status) => {
    const { saver, answer } = setup("v1");

    const done = saver.saveNow("text");
    await answer({ status, error: "no" });

    await expect(done).resolves.toBe(false);
  });

  test("says no once there has been a conflict", async () => {
    const { saver, calls, answer } = setup("v1");
    saver.saveNow("first");
    await answer({ status: "conflict", error: "no" });

    await expect(saver.saveNow("second")).resolves.toBe(false);
    expect(calls).toHaveLength(1);
  });
});

describe("a version saved somewhere else", () => {
  test("is taken up when nothing here is unsaved", async () => {
    const { saver, calls, wait } = setup("2026-12-17T10:00:00.000Z");

    expect(saver.adopt("2026-12-17T11:00:00.000Z", "theirs")).toBe(true);
    saver.change("Sam");
    await wait();

    expect(calls[0].version).toBe("2026-12-17T11:00:00.000Z");
  });

  test.each([
    ["older", "2026-12-17T09:00:00.000Z"],
    ["the same", "2026-12-17T10:00:00.000Z"],
    ["none", null],
  ])("is ignored when it is %s", (_, version) => {
    const { saver } = setup("2026-12-17T10:00:00.000Z");

    expect(saver.adopt(version, "theirs")).toBe(false);
  });

  test("is ignored while something here is unsaved", () => {
    const { saver } = setup();
    saver.change("Sam");

    expect(saver.adopt("2026-12-17T11:00:00.000Z", "theirs")).toBe(false);
  });
});
