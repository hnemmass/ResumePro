import { describe, expect, test } from "vitest";
import { GET } from "@/app/api/health/route";

describe("GET /api/health", () => {
  test("answers ok and is never cached", async () => {
    const response = GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: true });
  });
});
