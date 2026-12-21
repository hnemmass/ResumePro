import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

// Prisma does not read Next's env files. Variables already set are not replaced.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Migrations need a direct connection; `generate` needs none at all. An empty
  // DIRECT_URL (the server once the data has left Neon) means DATABASE_URL.
  datasource: { url: process.env.DIRECT_URL || process.env.DATABASE_URL || "" },
});
