import { z } from "zod";

const MIN_SECRET_LENGTH = 32;

/** An empty line in an env file means the variable is not set. */
const optional = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().optional(),
);

/** A copied key often brings a line break with it. */
const pasted = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() || undefined : value),
  z.string().optional(),
);

const envSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  BETTER_AUTH_SECRET: z.string().min(MIN_SECRET_LENGTH),
  BETTER_AUTH_URL: z.url({ protocol: /^https?$/ }),
  GOOGLE_CLIENT_ID: optional,
  GOOGLE_CLIENT_SECRET: optional,
  RESEND_API_KEY: optional,
  EMAIL_FROM: optional,
  ANTHROPIC_API_KEY: optional,
  // The bot check on the sign-in email, and the daily cleanup's password.
  TURNSTILE_SECRET_KEY: pasted,
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: pasted,
  CRON_SECRET: pasted,
  // Treated as paying until payment exists: email addresses, comma separated.
  TAILOR_EMAILS: pasted,
  // Who may open /admin: email addresses, comma separated. Empty means no one.
  ADMIN_EMAILS: pasted,
  // Paddle checkout (docs/paddle.md). Checkout opens only once all four are set;
  // the live price ids are built in and can be overridden.
  PADDLE_ENV: z.preprocess(
    (value) => (typeof value === "string" ? value.trim() || undefined : value),
    z.enum(["sandbox", "production"]).optional(),
  ),
  PADDLE_CLIENT_TOKEN: pasted,
  PADDLE_API_KEY: pasted,
  PADDLE_WEBHOOK_SECRET: pasted,
  PADDLE_PRICE_MONTHLY: pasted,
  PADDLE_PRICE_QUARTERLY: pasted,
  // Scrambles the address kept when the free analysis is used. Used for nothing
  // else. Named for the free resume it was first made for.
  FREE_RESUME_SECRET: z.preprocess(
    (value) => (typeof value === "string" ? value.trim() || undefined : value),
    z.string().min(MIN_SECRET_LENGTH).optional(),
  ),
});

export type Env = z.infer<typeof envSchema>;

/** Whether `email` is on a comma-separated list, ignoring capitals and spaces. */
export function onList(list: string | undefined, email: string): boolean {
  const wanted = email.trim().toLowerCase();
  if (!wanted) return false;
  return (list ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .includes(wanted);
}

/** Optional on a developer's machine, required on the live site. */
const PRODUCTION_ONLY = [
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "ANTHROPIC_API_KEY",
  "TURNSTILE_SECRET_KEY",
  "NEXT_PUBLIC_TURNSTILE_SITE_KEY",
  "CRON_SECRET",
  "FREE_RESUME_SECRET",
] as const;

function invalid(names: readonly unknown[]): Error {
  return new Error(`Missing or invalid environment variables: ${names.join(", ")}`);
}

/** Throws with the names of the bad variables, never their values. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (result.success) {
    // Leave out unset optional keys instead of carrying them as undefined.
    return Object.fromEntries(
      Object.entries(result.data).filter(([, value]) => value !== undefined),
    ) as Env;
  }

  throw invalid([...new Set(result.error.issues.map((issue) => issue.path[0]))]);
}

export function assertProductionEnv(env: Env): void {
  const missing = PRODUCTION_ONLY.filter((name) => !env[name]);
  if (missing.length > 0) throw invalid(missing);

  // Without https the session cookie is not marked Secure.
  const { protocol, hostname } = new URL(env.BETTER_AUTH_URL);
  if (protocol !== "https:" && hostname !== "localhost") {
    throw invalid(["BETTER_AUTH_URL"]);
  }
}
