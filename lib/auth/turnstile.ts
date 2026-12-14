import type { Env } from "@/lib/env";

/**
 * The bot check is on only with both keys: a widget with nothing to verify it,
 * or a check with no widget, would lock everyone out.
 */
export function turnstileKeys(
  env: Env,
): { siteKey: string; secretKey: string } | null {
  const siteKey = env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const secretKey = env.TURNSTILE_SECRET_KEY;
  return siteKey && secretKey ? { siteKey, secretKey } : null;
}
