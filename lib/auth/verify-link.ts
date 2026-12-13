import { parseEnv } from "@/lib/env";
import { log } from "@/lib/log";
import { auth } from "./auth";
import { CONFIRMED_HEADER } from "./confirm-link";

const AFTER_SIGN_IN = "/applications";

/**
 * Handles the confirm button. The library's own verify endpoint does the work,
 * so its rate limit and single use still apply.
 */
export async function verifyConfirmedLink(request: Request): Promise<Response> {
  const { origin } = new URL(parseEnv(process.env).BETTER_AUTH_URL);
  // Otherwise another site could submit the form and pick the account.
  if (request.headers.get("origin") !== origin) {
    return new Response("Forbidden", { status: 403 });
  }

  const backToSignIn = (error: string) =>
    Response.redirect(`${origin}/sign-in?error=${error}`, 303);

  const token = (await request.formData()).get("token");
  if (typeof token !== "string" || token === "") {
    return backToSignIn("INVALID_TOKEN");
  }

  const url = new URL("/api/auth/magic-link/verify", origin);
  url.searchParams.set("token", token);
  url.searchParams.set("callbackURL", AFTER_SIGN_IN);
  url.searchParams.set("errorCallbackURL", "/sign-in");

  const headers = new Headers(request.headers);
  headers.delete("content-type");
  headers.delete("content-length");
  headers.set(CONFIRMED_HEADER, "1");

  const response = await auth.handler(new Request(url, { headers }));
  if (response.status === 429) return backToSignIn("RATE_LIMITED");
  // A route handler has no error screen, so failures go back to sign-in.
  if (response.status >= 400) {
    log.error("sign-in failed", { status: response.status });
    return backToSignIn("FAILED");
  }
  return response;
}
