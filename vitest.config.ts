import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname) },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/global-setup.ts"],
    // Database tests share one database, so files run one at a time.
    fileParallelism: false,
    env: {
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ??
        "postgresql://resumepro:resumepro@localhost:5433/resumepro_test",
      // Made-up values: no test reaches Google or signs a real cookie.
      BETTER_AUTH_SECRET: "test-only-secret-not-used-anywhere-else",
      BETTER_AUTH_URL: "http://localhost:3000",
      GOOGLE_CLIENT_ID: "test-client-id",
      GOOGLE_CLIENT_SECRET: "test-client-secret",
      // The SDK is mocked. This keeps a real key in the shell out of tests.
      ANTHROPIC_API_KEY: "test-only-key",
      // Tests that need these set their own.
      TAILOR_EMAILS: "",
      ADMIN_EMAILS: "",
      FREE_RESUME_SECRET: "",
    },
    coverage: {
      provider: "v8",
      include: ["lib/**/*.ts", "app/**/actions.ts", "app/api/{profile,cron,jobs,resumes,billing}/**/route.ts", "templates/**/*.{ts,tsx}"],
      // utils.ts is shadcn's one-line re-export; generated/ is Prisma output.
      exclude: ["lib/utils.ts", "lib/generated/**"],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
