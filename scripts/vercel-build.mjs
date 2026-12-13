import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { assertProductionEnv, parseEnv } from "../lib/env.ts";

/**
 * What Vercel runs to build. Only a production build touches the database, so a
 * branch can never migrate the live one.
 *
 * Everything is checked first: once migrated, a build that cannot start would
 * replace a working site.
 *
 * @param {Record<string, string | undefined>} env
 * @returns {string[][]}
 */
export function buildSteps(env) {
  // Vercel caches node_modules, which can skip the postinstall that does this.
  const generate = ["prisma", "generate"];
  const build = ["next", "build"];
  if (env.VERCEL_ENV !== "production") return [generate, build];

  assertProductionEnv(parseEnv(env));
  // Prisma's migration lock is unreliable through Neon's pooler.
  if (!env.DIRECT_URL || new URL(env.DIRECT_URL).hostname.includes("-pooler")) {
    throw new Error("DIRECT_URL must be set to the unpooled connection string");
  }
  return [generate, ["prisma", "migrate", "deploy"], build];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const step of buildSteps(process.env)) {
    execFileSync("pnpm", ["exec", ...step], { stdio: "inherit" });
  }
}
