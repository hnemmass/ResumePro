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
    },
    coverage: {
      provider: "v8",
      include: ["lib/**/*.ts"],
      // utils.ts is shadcn's one-line re-export; generated/ is Prisma output.
      exclude: ["lib/utils.ts", "lib/generated/**"],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
