import path from "node:path";
import { defineConfig, mergeConfig } from "vitest/config";
import base from "../../vitest.config";

const root = path.resolve(import.meta.dirname, "../..");
const merged = mergeConfig(base, { root });

/** The unit test settings and database, for the accuracy run alone. */
export default defineConfig({
  ...merged,
  test: { ...merged.test, include: ["scripts/import-accuracy/*.acc.ts"] },
});
