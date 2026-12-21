import { describe, expect, test } from "vitest";
import { assertProductionEnv, onList, parseEnv } from "@/lib/env";

const valid = {
  DATABASE_URL: "postgresql://user:pw@localhost:5433/db",
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
};

const production = {
  ...valid,
  GOOGLE_CLIENT_ID: "id",
  GOOGLE_CLIENT_SECRET: "secret",
  RESEND_API_KEY: "key",
  EMAIL_FROM: "ResumePro <sign-in@example.test>",
  ANTHROPIC_API_KEY: "key",
  TURNSTILE_SECRET_KEY: "key",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "key",
  CRON_SECRET: "made-up-cron-secret",
  FREE_RESUME_SECRET: "made-up-free-resume-secret-32-chars-x",
};

describe("parseEnv", () => {
  test("returns the typed values when everything is set", () => {
    expect(parseEnv(valid)).toEqual(valid);
  });

  test.each(Object.keys(valid))("stops startup when %s is missing", (name) => {
    expect(() => parseEnv({ ...valid, [name]: undefined })).toThrow(name);
  });

  test("rejects a database URL that is not Postgres", () => {
    expect(() =>
      parseEnv({ ...valid, DATABASE_URL: "https://example.com" }),
    ).toThrow(/DATABASE_URL/);
  });

  test("rejects a signing secret that is too short", () => {
    expect(() =>
      parseEnv({ ...valid, BETTER_AUTH_SECRET: "short" }),
    ).toThrow(/BETTER_AUTH_SECRET/);
  });

  test("treats an empty optional variable as not set", () => {
    expect(
      parseEnv({ ...valid, GOOGLE_CLIENT_ID: "", RESEND_API_KEY: "" }),
    ).toEqual(valid);
  });

  test("drops the line break a copied key brings with it", () => {
    const env = parseEnv({ ...valid, CRON_SECRET: "made-up-secret\n" });

    expect(env.CRON_SECRET).toBe("made-up-secret");
  });

  test("rejects a free-resume secret that is too short", () => {
    expect(() =>
      parseEnv({ ...valid, FREE_RESUME_SECRET: "short" }),
    ).toThrow(/FREE_RESUME_SECRET/);
  });

  test("reads the list of who may tailor", () => {
    const env = parseEnv({ ...valid, TAILOR_EMAILS: "sam@example.test\n" });

    expect(env.TAILOR_EMAILS).toBe("sam@example.test");
  });

  test("reads the list of admins", () => {
    const env = parseEnv({ ...valid, ADMIN_EMAILS: " sam@example.test \n" });

    expect(env.ADMIN_EMAILS).toBe("sam@example.test");
  });

  test("never puts the rejected value in the error", () => {
    const secret = "mysql://admin:hunter2@host/db";

    expect(() => parseEnv({ ...valid, DATABASE_URL: secret })).toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining("hunter2"),
      }),
    );
  });
});

describe("assertProductionEnv", () => {
  test("accepts a complete environment", () => {
    expect(() => assertProductionEnv(parseEnv(production))).not.toThrow();
  });

  test("refuses a plain http address on the live site", () => {
    const env = parseEnv({
      ...production,
      BETTER_AUTH_URL: "http://resumepro.example",
    });

    expect(() => assertProductionEnv(env)).toThrow(/BETTER_AUTH_URL/);
  });

  test("accepts https", () => {
    const env = parseEnv({
      ...production,
      BETTER_AUTH_URL: "https://resumepro.example",
    });

    expect(() => assertProductionEnv(env)).not.toThrow();
  });

  test.each([
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "RESEND_API_KEY",
    "EMAIL_FROM",
    "ANTHROPIC_API_KEY",
    "TURNSTILE_SECRET_KEY",
    "NEXT_PUBLIC_TURNSTILE_SITE_KEY",
    "CRON_SECRET",
    "FREE_RESUME_SECRET",
  ])("stops a production server without %s", (name) => {
    const env = parseEnv({ ...production, [name]: undefined });

    expect(() => assertProductionEnv(env)).toThrow(name);
  });
});

describe("onList", () => {
  test("finds an address, ignoring capitals and spaces", () => {
    expect(onList("alex@example.test, Sam@Example.test ", "sam@EXAMPLE.test")).toBe(true);
  });

  test.each([undefined, "", " , ", "sam@example.test"])("doesn't match against %j", (list) => {
    expect(onList(list, "alex@example.test")).toBe(false);
    expect(onList(list, "")).toBe(false);
  });
});
