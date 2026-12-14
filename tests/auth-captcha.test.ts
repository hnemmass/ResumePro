import { randomInt, randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { db } from "@/lib/db/client";

const ORIGIN = "http://localhost:3000";
const SITE_VERIFY = "challenges.cloudflare.com/turnstile/v0/siteverify";

let POST: (request: Request) => Promise<Response>;

// The auth settings are read once, so they are set before it is loaded.
beforeAll(async () => {
  vi.stubEnv("TURNSTILE_SECRET_KEY", "made-up-secret-key");
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "made-up-site-key");
  vi.resetModules();
  ({ POST } = await import("@/app/api/auth/[...all]/route"));
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await db.verification.deleteMany();
  await db.rateLimit.deleteMany();
  await db.$disconnect();
});

const askForLink = (headers: Record<string, string> = {}) =>
  POST(
    new Request(`${ORIGIN}/api/auth/sign-in/magic-link`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: ORIGIN,
        "x-forwarded-for": `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`,
        ...headers,
      },
      body: JSON.stringify({ email: `${randomUUID()}@example.test` }),
    }),
  );

/** Cloudflare's answer, without reaching it. */
const cloudflareSays = (success: boolean) =>
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    expect(String(input instanceof Request ? input.url : input)).toContain(SITE_VERIFY);
    return Response.json({ success });
  });

describe("asking for a sign-in link with the bot check on", () => {
  test("is refused without the check's answer, and sends nothing", async () => {
    const before = await db.verification.count();

    const response = await askForLink();

    expect(response.status).toBe(400);
    expect(await db.verification.count()).toBe(before);
  });

  test("is refused when Cloudflare rejects the answer", async () => {
    cloudflareSays(false);
    const before = await db.verification.count();

    const response = await askForLink({ "x-captcha-response": "bad" });

    expect(response.status).toBe(403);
    expect(await db.verification.count()).toBe(before);
  });

  test("goes through when Cloudflare accepts it", async () => {
    cloudflareSays(true);
    // The link is printed here, as no email service is set up.
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    vi.spyOn(console, "log").mockImplementation(() => {});

    const response = await askForLink({ "x-captcha-response": "good" });

    expect(response.status).toBe(200);
  });
});
