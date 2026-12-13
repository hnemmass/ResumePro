import { describe, expect, test } from "vitest";
import { assertProductionEnv, parseEnv } from "@/lib/env";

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
  ])("stops a production server without %s", (name) => {
    const env = parseEnv({ ...production, [name]: undefined });

    expect(() => assertProductionEnv(env)).toThrow(name);
  });
});
