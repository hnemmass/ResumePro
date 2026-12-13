/**
 * Sent with the verify request only by the confirm button's handler. A link
 * cannot set a header, and another site cannot without permission we never give.
 */
export const CONFIRMED_HEADER = "x-link-confirmed";

/** The page an emailed link opens. Opening it signs nobody in. */
export function confirmPageUrl(baseUrl: string, token: string): string {
  const url = new URL("/sign-in/confirm", baseUrl);
  url.searchParams.set("token", token);
  return url.toString();
}
