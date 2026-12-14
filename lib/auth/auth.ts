import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { captcha } from "better-auth/plugins/captcha";
import { magicLink } from "better-auth/plugins/magic-link";
import { db } from "@/lib/db/client";
import { deleteLink } from "@/lib/db/verification";
import { parseEnv } from "@/lib/env";
import { confirmPageUrl, CONFIRMED_HEADER } from "./confirm-link";
import { guardSignIn } from "./link-request";
import { hashLinkToken } from "./link-token";
import { createMagicLinkSender } from "./send-magic-link";
import { turnstileKeys } from "./turnstile";

const LINK_LIFETIME_SECONDS = 5 * 60;
/** Per client address, for asking for a link and for following one. */
const LINK_RATE_LIMIT = { window: 60, max: 5 };

const env = parseEnv(process.env);
const sendMagicLink = createMagicLinkSender(env, process.env.NODE_ENV);

const google =
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? {
        google: {
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
          // Redirect flow only: a posted ID token could be a stolen one.
          disableIdTokenSignIn: true,
          requireEmailVerification: true,
        },
      }
    : {};

const turnstile = turnstileKeys(env);
/** Stops scripts asking for links by the thousand. Google has its own check. */
const botCheck = turnstile
  ? [
      captcha({
        provider: "cloudflare-turnstile",
        secretKey: turnstile.secretKey,
        endpoints: ["/sign-in/magic-link"],
      }),
    ]
  : [];

/** Nothing uses these, and they would widen what a stolen session can read. */
const UNUSED_PATHS = [
  "/list-sessions",
  "/account-info",
  "/get-access-token",
  "/refresh-token",
  "/update-user",
  "/update-session",
];

/** Nothing reads the ID token after sign-in, so it is never kept. */
const dropIdToken = async <T extends object>(data: T) => ({
  data: { ...data, idToken: null },
});

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: prismaAdapter(db, { provider: "postgresql", transaction: true }),
  // Explicit, because the library turns this off by itself under a test runner.
  advanced: { disableOriginCheck: false },
  socialProviders: google,
  account: { encryptOAuthTokens: true },
  databaseHooks: {
    account: {
      create: { before: dropIdToken },
      update: { before: dropIdToken },
    },
  },
  disabledPaths: UNUSED_PATHS,
  hooks: { before: guardSignIn },
  // On in every environment, and in the database so instances share it.
  rateLimit: {
    enabled: true,
    storage: "database",
    customRules: {
      // A bare GET is only redirected. Counting it would let another site use
      // up a visitor's tries and block their confirm button.
      "/magic-link/verify": (request, rule) =>
        request.headers.get(CONFIRMED_HEADER) ? rule : false,
    },
  },
  plugins: [
    ...botCheck,
    magicLink({
      expiresIn: LINK_LIFETIME_SECONDS,
      // Hashed here so a link that could not be sent can be found again.
      storeToken: { type: "custom-hasher", hash: async (token) => hashLinkToken(token) },
      rateLimit: LINK_RATE_LIMIT,
      sendMagicLink: async ({ email, token }) => {
        const url = confirmPageUrl(env.BETTER_AUTH_URL, token);
        try {
          await sendMagicLink({ email, url });
        } catch (error) {
          // Left behind, it would count toward the limit of unused links.
          await deleteLink(hashLinkToken(token));
          throw error;
        }
      },
    }),
    // Must stay last: it forwards cookies set by the plugins before it.
    nextCookies(),
  ],
});
