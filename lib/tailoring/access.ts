import { parseEnv } from "@/lib/env";

type Account = { email: string; emailVerified: boolean };

/**
 * Until payment exists, the addresses in `TAILOR_EMAILS` are treated as paying:
 * they may tailor and are not held to one analysis. Daily limits still apply.
 */
export function mayTailor({ email, emailVerified }: Account): boolean {
  if (!emailVerified) return false;
  const listed = (parseEnv(process.env).TAILOR_EMAILS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return listed.includes(email.trim().toLowerCase());
}
