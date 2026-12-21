import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { onList, parseEnv } from "@/lib/env";

type Account = { email: string; emailVerified: boolean };

/** Only a verified address in `ADMIN_EMAILS`. */
export function isAdmin({ email, emailVerified }: Account): boolean {
  return emailVerified && onList(parseEnv(process.env).ADMIN_EMAILS, email);
}

/**
 * The check that protects the admin page and its actions. Anyone else gets
 * "not found", so the page's address tells them nothing.
 */
export async function requireAdmin() {
  const user = await requireUser();
  if (!isAdmin(user)) notFound();
  return user;
}
