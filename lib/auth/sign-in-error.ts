const MESSAGES: Record<string, string> = {
  INVALID_TOKEN: "That link has expired or was already used. Send a new one.",
  EXPIRED_TOKEN: "That link has expired or was already used. Send a new one.",
  RATE_LIMITED: "Too many tries. Wait a minute, then open your link again.",
};

const FALLBACK = "Sign-in didn't work. Try again.";

/**
 * Turns the `error` query parameter into a message. Anyone can write that
 * parameter, so its text is never shown.
 */
export function signInErrorMessage(
  code: string | string[] | undefined,
): string | null {
  if (code === undefined) return null;
  if (typeof code !== "string" || !Object.hasOwn(MESSAGES, code)) {
    return FALLBACK;
  }
  return MESSAGES[code];
}
