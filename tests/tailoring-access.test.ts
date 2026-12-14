import { afterEach, describe, expect, test, vi } from "vitest";
import { mayTailor } from "@/lib/tailoring/access";

const user = (email: string, emailVerified = true) => ({
  email,
  emailVerified,
});

const allow = (list: string) => vi.stubEnv("TAILOR_EMAILS", list);

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("mayTailor", () => {
  test("allows an address on the list", () => {
    allow("sam@example.test");

    expect(mayTailor(user("sam@example.test"))).toBe(true);
  });

  test("ignores capitals and the spaces around a list entry", () => {
    allow("alex@example.test, Sam@Example.test ");

    expect(mayTailor(user("sam@EXAMPLE.test"))).toBe(true);
  });

  test("refuses an address that is not on the list", () => {
    allow("sam@example.test");

    expect(mayTailor(user("alex@example.test"))).toBe(false);
  });

  test("refuses a variant of a listed address", () => {
    allow("sam@example.test");

    expect(mayTailor(user("sam+extra@example.test"))).toBe(false);
  });

  test("refuses a listed address that was never verified", () => {
    allow("sam@example.test");

    expect(mayTailor(user("sam@example.test", false))).toBe(false);
  });

  test.each(["", " , "])("refuses everyone when the list is %j", (list) => {
    allow(list);

    expect(mayTailor(user("sam@example.test"))).toBe(false);
    expect(mayTailor(user(""))).toBe(false);
  });
});
