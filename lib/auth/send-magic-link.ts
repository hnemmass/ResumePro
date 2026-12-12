import type { Env } from "@/lib/env";

const RESEND_URL = "https://api.resend.com/emails";
const SEND_TIMEOUT_MS = 10_000;

type MagicLink = { email: string; url: string };

async function sendWithResend(
  apiKey: string,
  from: string,
  { email, url }: MagicLink,
): Promise<void> {
  const response = await fetch(RESEND_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject: "Sign in to ResumePro",
      text: `Open this link to sign in to ResumePro:\n\n${url}\n\nIt works once and expires in 5 minutes. If you did not ask for it, ignore this email.`,
    }),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });

  // The response body can echo the address, so only the status is reported.
  if (!response.ok) {
    throw new Error(`Sign-in email failed with status ${response.status}`);
  }
}

export function createMagicLinkSender(env: Env, nodeEnv: string | undefined) {
  return async (link: MagicLink): Promise<void> => {
    const { RESEND_API_KEY, EMAIL_FROM } = env;
    if (RESEND_API_KEY && EMAIL_FROM) {
      return sendWithResend(RESEND_API_KEY, EMAIL_FROM, link);
    }
    // A printed link signs in whoever reads the server log.
    if (nodeEnv === "production") {
      throw new Error("RESEND_API_KEY and EMAIL_FROM are required to send email");
    }
    // Deliberately not `log`, which redacts links.
    process.stdout.write(`\nSign-in link (development only):\n${link.url}\n\n`);
  };
}
