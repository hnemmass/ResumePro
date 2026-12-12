import { afterEach, describe, expect, test, vi } from "vitest";
import { log } from "@/lib/log";

function captured(run: () => void): string {
  const spy = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  run();
  return spy.mock.calls.map((call) => String(call[0])).join("");
}

describe("log", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("writes one JSON line with level, message and fields", () => {
    const output = captured(() => log.info("user signed in", { userId: "u1" }));

    expect(JSON.parse(output)).toMatchObject({
      level: "info",
      message: "user signed in",
      userId: "u1",
    });
    expect(output.endsWith("\n")).toBe(true);
  });

  test("hides tokens, sign-in links, emails and resume text", () => {
    const output = captured(() =>
      log.error("failed", {
        token: "abc123",
        url: "https://x.test/verify?token=abc123",
        email: "a@b.test",
        nested: { resumeText: "secret career", password: "pw1234" },
      }),
    );

    for (const value of ["abc123", "a@b.test", "secret career", "pw1234"]) {
      expect(output).not.toContain(value);
    }
  });

  test("records an error's name and message", () => {
    const output = captured(() =>
      log.error("query failed", { error: new TypeError("boom") }),
    );

    expect(JSON.parse(output).error).toEqual({
      name: "TypeError",
      message: "boom",
    });
  });
});
