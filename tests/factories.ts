import { randomUUID } from "node:crypto";
import { db } from "@/lib/db/client";

/** A user owning one row in every table that holds user data. */
export async function createUserWithData() {
  const unique = randomUUID();
  const user = await db.user.create({
    data: {
      id: unique,
      name: "Sam Rivera",
      email: `${unique}@example.test`,
      sessions: {
        create: {
          id: randomUUID(),
          token: randomUUID(),
          expiresAt: new Date(Date.now() + 60_000),
        },
      },
      accounts: {
        create: { id: randomUUID(), accountId: unique, providerId: "google" },
      },
      profile: {
        create: {
          data: { version: 1, contact: { fullName: "Sam Rivera", email: "" } },
        },
      },
      usageEvents: {
        create: {
          purpose: "analysis",
          model: "test-model",
          inputTokens: 10,
          outputTokens: 5,
          costUsd: "0.000100",
        },
      },
    },
  });
  const job = await db.job.create({
    data: {
      userId: user.id,
      title: "Project coordinator",
      company: "Contoso",
      postText: "Coordinate releases.",
    },
  });
  const resume = await db.tailoredResume.create({
    data: {
      jobId: job.id,
      profileSnapshot: {},
      result: {},
      model: "test-model",
      changes: {
        create: {
          position: 0,
          kind: "REWRITE",
          targetId: "b1",
          before: "Responsible for releases",
          after: "Coordinated releases",
          reason: "The post asks for release coordination",
          sourceIds: ["b1"],
        },
      },
    },
  });

  return { user, job, resume };
}
