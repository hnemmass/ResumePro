import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins/magic-link";
import { db } from "@/lib/db/client";
import { parseEnv } from "@/lib/env";
import { guardLinkRequest } from "./link-request";
import { createMagicLinkSender } from "./send-magic-link";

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
  hooks: { before: guardLinkRequest },
  // On in every environment, and in the database so instances share it.
  rateLimit: { enabled: true, storage: "database" },
  plugins: [
    magicLink({
      expiresIn: LINK_LIFETIME_SECONDS,
      storeToken: "hashed",
      rateLimit: LINK_RATE_LIMIT,
      sendMagicLink: ({ email, url }) => sendMagicLink({ email, url }),
    }),
    // Must stay last: it forwards cookies set by the plugins before it.
    nextCookies(),
  ],
});
