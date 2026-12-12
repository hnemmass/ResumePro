import { PrismaPg } from "@prisma/adapter-pg";
import { parseEnv } from "@/lib/env";
import { PrismaClient } from "@/lib/generated/prisma/client";

function createClient(): PrismaClient {
  const { DATABASE_URL } = parseEnv(process.env);
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: DATABASE_URL }),
  });
}

// One client per process, so dev reloads do not exhaust connections.
const globalStore = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalStore.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalStore.prisma = db;
