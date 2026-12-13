import { APIError, createAuthMiddleware } from "better-auth/api";
import { countPendingLinks } from "@/lib/db/verification";
import { confirmPageUrl, CONFIRMED_HEADER } from "./confirm-link";

/** Unused links one address can hold before no more are sent. */
const MAX_PENDING_LINKS = 3;

/**
 * Runs before the sign-in endpoints.
 *
 * Google: the library stores any `additionalData` a caller sends. Nothing here
 * sends it, so it is refused.
 *
 * Verify: an address opened directly goes to the confirm page, so following a
 * link alone never signs anyone in.
 *
 * Request: the rate limit is per client address, so this is what stops many of
 * them flooding one inbox.
 */
export const guardSignIn = createAuthMiddleware(async (ctx) => {
  if (ctx.body?.additionalData !== undefined) {
    throw new APIError("BAD_REQUEST", { message: "Unexpected field" });
  }
  if (ctx.path === "/magic-link/verify" && !ctx.headers?.get(CONFIRMED_HEADER)) {
    throw ctx.redirect(
      confirmPageUrl(ctx.context.baseURL, String(ctx.query?.token ?? "")),
    );
  }
  if (ctx.path !== "/sign-in/magic-link") return;

  const { email, name, metadata } = ctx.body ?? {};
  if (name !== undefined || metadata !== undefined) {
    throw new APIError("BAD_REQUEST", { message: "Only an email is accepted" });
  }
  // A missing or malformed address is left for the endpoint to reject.
  if (typeof email !== "string" || email === "") return;

  // Answered like a sent link, so the response reveals nothing.
  if ((await countPendingLinks(email)) >= MAX_PENDING_LINKS) {
    return ctx.json({ status: true });
  }
});
