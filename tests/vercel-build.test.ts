import { describe, expect, test } from "vitest";
import pkg from "@/package.json";
import vercel from "@/vercel.json";
import { buildSteps } from "@/scripts/vercel-build.mjs";

const generate = ["prisma", "generate"];
const migrate = ["prisma", "migrate", "deploy"];
const build = ["next", "build"];

/** Made-up values with the shape of a complete production setup. */
const live = {
  VERCEL_ENV: "production",
  DATABASE_URL: "postgresql://user:pw@ep-x-pooler.example.test/resumepro",
  DIRECT_URL: "postgresql://user:pw@ep-x.example.test/resumepro",
  BETTER_AUTH_SECRET: "made-up-secret-that-is-long-enough-to-pass",
  BETTER_AUTH_URL: "https://resumepro.example.test",
  GOOGLE_CLIENT_ID: "id",
  GOOGLE_CLIENT_SECRET: "secret",
  RESEND_API_KEY: "key",
  EMAIL_FROM: "ResumePro <hello@example.test>",
  ANTHROPIC_API_KEY: "key",
  TURNSTILE_SECRET_KEY: "key",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "key",
  CRON_SECRET: "made-up-cron-secret",
  FREE_RESUME_SECRET: "made-up-free-resume-secret-32-chars-x",
};

describe("build on Vercel", () => {
  test("generates the client, migrates, then builds for production", () => {
    expect(buildSteps(live)).toEqual([generate, migrate, build]);
  });

  test.each([
    "DATABASE_URL",
    "BETTER_AUTH_SECRET",
    "BETTER_AUTH_URL",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "RESEND_API_KEY",
    "EMAIL_FROM",
    "ANTHROPIC_API_KEY",
    "TURNSTILE_SECRET_KEY",
    "NEXT_PUBLIC_TURNSTILE_SITE_KEY",
    "CRON_SECRET",
    "FREE_RESUME_SECRET",
    "DIRECT_URL",
  ])("stops a production build before any step without %s", (name) => {
    expect(() => buildSteps({ ...live, [name]: "" })).toThrow(name);
  });

  test("refuses a live address without https", () => {
    const env = { ...live, BETTER_AUTH_URL: "http://resumepro.example.test" };

    expect(() => buildSteps(env)).toThrow("BETTER_AUTH_URL");
  });

  test("refuses to migrate through the pooled connection", () => {
    const env = { ...live, DIRECT_URL: live.DATABASE_URL };

    expect(() => buildSteps(env)).toThrow("DIRECT_URL");
  });

  test.each(["preview", "development", undefined])(
    "leaves the database alone when VERCEL_ENV is %j",
    (name) => {
      const steps = buildSteps({ ...live, VERCEL_ENV: name });

      expect(steps).toEqual([generate, build]);
    },
  );

  test("is what Vercel runs", () => {
    expect(vercel.buildCommand).toBe("node scripts/vercel-build.mjs");
  });

  test("deploys only the main branch", () => {
    expect(vercel.git.deploymentEnabled).toEqual({ "**": false, main: true });
  });

  test("builds with the Node version the tests run on", () => {
    expect(pkg.engines.node).toBe("24.x");
  });

  // Sign-in only works on one address, the one in BETTER_AUTH_URL.
  test("sends the www address to the main one", () => {
    // On Vercel "/:path*" did not match the home page, so it has its own rule.
    expect(vercel.redirects).toEqual([
      {
        source: "/",
        has: [{ type: "host", value: "www.resumepro.dev" }],
        destination: "https://resumepro.dev/",
        permanent: true,
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.resumepro.dev" }],
        destination: "https://resumepro.dev/:path*",
        permanent: true,
      },
    ]);
  });
});
