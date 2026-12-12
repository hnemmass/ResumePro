import { db } from "./client";
import { requireId } from "./require-id";

/** Ownership runs through the job, which holds the userId. */
export async function getTailoredResume(userId: string, resumeId: string) {
  return db.tailoredResume.findFirst({
    where: {
      id: requireId("resumeId", resumeId),
      job: { userId: requireId("userId", userId) },
    },
    include: { changes: { orderBy: { position: "asc" } } },
  });
}
