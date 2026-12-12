import { afterEach, describe, expect, test, vi } from "vitest";
import { createMagicLinkSender } from "@/lib/auth/send-magic-link";
import { parseEnv } from "@/lib/env";

const base = {
  DATABASE_URL: "postgresql://user:pw@localhost:5433/db",
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
};
const withResend = parseEnv({
  ...base,
  RESEND_API_KEY: "re_test_key",
  EMAIL_FROM: "ResumePro <sign-in@example.test>",
});
const link = {
  email: "sam@example.test",
  url: "http://localhost:3000/api/auth/magic-link/verify?token=abc",
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("without an email service", () => {
  test("prints the link in development", async () => {
    const write = vi.spyOn(process.stdout, "write").mockReturnValue(true);

    await createMagicLinkSender(parseEnv(base), "development")(link);

    expect(write).toHaveBeenCalledWith(expect.stringContaining(link.url));
  });

  test("refuses in production and prints nothing", async () => {
    const write = vi.spyOn(process.stdout, "write").mockReturnValue(true);

    await expect(
      createMagicLinkSender(parseEnv(base), "production")(link),
    ).rejects.toThrow(/RESEND_API_KEY/);
    expect(write).not.toHaveBeenCalled();
  });
});

describe("with Resend", () => {
  test("sends the link to the address that asked", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetch);
    const write = vi.spyOn(process.stdout, "write").mockReturnValue(true);

    await createMagicLinkSender(withResend, "production")(link);

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers.Authorization).toBe("Bearer re_test_key");
    expect(JSON.parse(init.body)).toMatchObject({
      from: "ResumePro <sign-in@example.test>",
      to: ["sam@example.test"],
      text: expect.stringContaining(link.url),
    });
    expect(write).not.toHaveBeenCalled();
  });

  test("fails without repeating the address or link", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(link.email, { status: 422 })),
    );

    const failure = createMagicLinkSender(withResend, "production")(link);

    await expect(failure).rejects.toThrow(/422/);
    await expect(failure).rejects.toThrow(
      expect.objectContaining({
        message: expect.not.stringMatching(/sam@|token=/),
      }),
    );
  });
});
