import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;
/** Answers in place of the Claude API. */
const CLAUDE_PORT = 3101;
/** The dev server prints sign-in links here, and the tests read them back. */
export const SERVER_LOG = ".e2e/server.log";
/** May tailor, one for each project. Deleted at the start of every run. */
export const tailorEmail = (project: string) => `tailor-${project}@example.test`;
const PROJECTS = ["desktop", "mobile"];
/** Listed too, so not held to the one free analysis, for tests that need two. */
const PAID_TESTS = [
  "again",
  "message",
  "unsaved",
  "tabs",
  "edits",
  "unchanged",
  "export",
  "next",
  "replace",
  "marks",
] as const;
export const paidEmail = (project: string, test: (typeof PAID_TESTS)[number]) =>
  `paid-${test}-${project}@example.test`;

/** Who may open the admin page in these tests. */
export const adminEmail = (project: string) => `admin-${project}@example.test`;

const databaseUrl =
  process.env.E2E_DATABASE_URL ??
  "postgresql://resumepro:resumepro@localhost:5433/resumepro_e2e";

// The tests create and delete accounts, so refuse to run against anything else.
if (!new URL(databaseUrl).pathname.endsWith("_e2e")) {
  throw new Error("The end-to-end database name must end in _e2e");
}

const chrome = devices["Desktop Chrome"];

export default defineConfig({
  testDir: "e2e",
  // One at a time: a printed link does not say which address asked for it.
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...chrome, viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...chrome, viewport: { width: 390, height: 844 } } },
  ],
  webServer: [
    {
      command: `node e2e/claude-stand-in.mjs ${CLAUDE_PORT}`,
      url: `http://localhost:${CLAUDE_PORT}`,
      reuseExistingServer: false,
    },
    {
      // Usage rows outlive their users, and would fill the app's limit over many runs.
      command: `mkdir -p .e2e && pnpm prisma migrate deploy && echo "DELETE FROM usage_event; DELETE FROM \\\"user\\\" WHERE email LIKE 'tailor-%@example.test' OR email LIKE 'paid-%@example.test';" | pnpm prisma db execute --stdin && pnpm dev --port ${PORT} > ${SERVER_LOG} 2>&1`,
      url: baseURL,
      reuseExistingServer: false,
      timeout: 120_000,
      // Set here, these win over .env.local, so no live service is reached.
      env: {
        DATABASE_URL: databaseUrl,
        DIRECT_URL: databaseUrl,
        BETTER_AUTH_URL: baseURL,
        BETTER_AUTH_SECRET: "e2e-only-secret-not-used-anywhere-else",
        GOOGLE_CLIENT_ID: "e2e-client-id",
        GOOGLE_CLIENT_SECRET: "e2e-client-secret",
        RESEND_API_KEY: "",
        EMAIL_FROM: "",
        // The bot check is Cloudflare's, so it is off here.
        NEXT_PUBLIC_TURNSTILE_SITE_KEY: "",
        TURNSTILE_SECRET_KEY: "",
        ANTHROPIC_API_KEY: "e2e-made-up-key",
        ANTHROPIC_BASE_URL: `http://localhost:${CLAUDE_PORT}`,
        TAILOR_EMAILS: PROJECTS.flatMap((project) => [
          tailorEmail(project),
          ...PAID_TESTS.map((test) => paidEmail(project, test)),
        ]).join(","),
        ADMIN_EMAILS: PROJECTS.map(adminEmail).join(","),
        FREE_RESUME_SECRET: "e2e-only-free-analysis-secret-32-chars",
      },
    },
  ],
});
