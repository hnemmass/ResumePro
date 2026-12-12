import { execFileSync } from "node:child_process";
import type { TestProject } from "vitest/node";

/** Applies migrations to the test database before any test runs. */
export default function setup(project: TestProject): void {
  const url = project.config.env.DATABASE_URL ?? "";

  // Tests delete rows, so refuse to run against anything else.
  if (!new URL(url).pathname.endsWith("_test")) {
    throw new Error("The test database name must end in _test");
  }

  execFileSync("pnpm", ["prisma", "migrate", "deploy"], {
    // Prisma prefers DIRECT_URL, so set both or a live one in .env.local wins.
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
    stdio: "pipe",
  });
}
