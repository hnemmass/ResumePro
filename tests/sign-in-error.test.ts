import { describe, expect, test } from "vitest";
import { signInErrorMessage } from "@/lib/auth/sign-in-error";

describe("sign-in error message", () => {
  test("is absent when there is no error", () => {
    expect(signInErrorMessage(undefined)).toBeNull();
  });

  test.each(["INVALID_TOKEN", "EXPIRED_TOKEN"])(
    "asks for a new link after %s",
    (code) => {
      expect(signInErrorMessage(code)).toBe(
        "That link has expired or was already used. Send a new one.",
      );
    },
  );

  test("asks the person to wait after too many tries", () => {
    expect(signInErrorMessage("RATE_LIMITED")).toBe(
      "Too many tries. Wait a minute, then open your link again.",
    );
  });

  test("does not repeat text taken from the address bar", () => {
    const message = signInErrorMessage("Call 555 to unlock your account");

    expect(message).toBe("Sign-in didn't work. Try again.");
  });

  test("copes with the parameter being repeated", () => {
    expect(signInErrorMessage(["a", "b"])).toBe(
      "Sign-in didn't work. Try again.",
    );
  });
});
