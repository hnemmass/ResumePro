import { parseEnv } from "@/lib/env";

type Account = { email: string; emailVerified: boolean };

/**
 * Until a resume can be exported, only the addresses in `TAILOR_EMAILS` may
 * tailor, with no free-resume limit. Daily limits still apply.
 */
export function mayTailor({ email, emailVerified }: Account): boolean {
  if (!emailVerified) return false;
  const listed = (parseEnv(process.env).TAILOR_EMAILS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return listed.includes(email.trim().toLowerCase());
}
