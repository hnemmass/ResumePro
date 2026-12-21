import { describe, expect, test, vi } from "vitest";
import { msUntilNext, runCleanup } from "@/scripts/daily-cleanup.mjs";

const at = (iso: string) => new Date(iso).getTime();
const HOUR_MS = 60 * 60 * 1000;

describe("msUntilNext", () => {
  test("waits for today's run when it is still ahead", () => {
    expect(msUntilNext(at("2026-12-21T01:00:00Z"))).toBe(2 * HOUR_MS);
  });

  test("waits for tomorrow once today's run has passed", () => {
    expect(msUntilNext(at("2026-12-21T18:00:00Z"))).toBe(9 * HOUR_MS);
  });

  test("never answers zero, so a run at 03:00 sharp is not repeated", () => {
    expect(msUntilNext(at("2026-12-21T03:00:00Z"))).toBe(24 * HOUR_MS);
  });

  test("takes another hour", () => {
    expect(msUntilNext(at("2026-12-21T03:00:00Z"), 4)).toBe(HOUR_MS);
  });
});

describe("runCleanup", () => {
  const url = "http://app:3000/api/cron/erase-quota-keys";

  test("sends the secret the way the route expects it", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    expect(await runCleanup({ url, secret: "s3cret", fetchImpl })).toBe(true);
    expect(fetchImpl).toHaveBeenCalledWith(
      url,
      expect.objectContaining({ headers: { authorization: "Bearer s3cret" } }),
    );
  });

  test("reports a refused call", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("{}", { status: 401 }));
    expect(await runCleanup({ url, secret: "wrong", fetchImpl })).toBe(false);
  });

  test("reports an app that cannot be reached, without throwing", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    expect(await runCleanup({ url, secret: "s3cret", fetchImpl })).toBe(false);
  });
});
