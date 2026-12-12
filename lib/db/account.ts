import { db } from "./client";
import { requireId } from "./require-id";

/** Removes the user; the database cascades to everything they own. */
export async function deleteUser(userId: string): Promise<void> {
  await db.user.delete({ where: { id: requireId("userId", userId) } });
}
