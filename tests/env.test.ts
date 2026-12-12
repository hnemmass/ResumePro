import { describe, expect, test } from "vitest";
import { parseEnv } from "@/lib/env";

const valid = { DATABASE_URL: "postgresql://user:pw@localhost:5433/db" };

describe("parseEnv", () => {
  test("returns the typed values when everything is set", () => {
    expect(parseEnv(valid)).toEqual(valid);
  });

  test("stops startup naming a missing variable", () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
  });

  test("rejects a database URL that is not Postgres", () => {
    expect(() => parseEnv({ DATABASE_URL: "https://example.com" })).toThrow(
      /DATABASE_URL/,
    );
  });

  test("never puts the rejected value in the error", () => {
    const secret = "mysql://admin:hunter2@host/db";

    expect(() => parseEnv({ DATABASE_URL: secret })).toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining("hunter2"),
      }),
    );
  });
});
