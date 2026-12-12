import { db } from "./client";
import { requireId } from "./require-id";

export async function getProfile(userId: string) {
  return db.profile.findUnique({
    where: { userId: requireId("userId", userId) },
  });
}
