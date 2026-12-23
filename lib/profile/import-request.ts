/** Sends a PDF to the import route from the browser. */

import { z } from "zod";
import type { ImportedResume } from "@/lib/ai/import";
import { profileSchema } from "./schema";

/** Caddy refuses request bodies over 6 MB (deploy/Caddyfile); 4 MB leaves room for the form. */
export const MAX_PDF_BYTES = 4 * 1024 * 1024;
/** Says whose profile is on screen, so another account is never charged for it. */
export const OWNER_HEADER = "X-Profile-Owner";
export const TOO_BIG = `That file is over ${MAX_PDF_BYTES / 1024 / 1024} MB.`;

const FAILED = "We couldn't import your resume. Check your connection and try again.";

export type ImportResult =
  | { status: "imported"; data: ImportedResume }
  | { status: "failed"; error: string }
  | { status: "cancelled" };

const replySchema = z.discriminatedUnion("success", [
  z.object({
    success: z.literal(true),
    data: z.object({ profile: profileSchema, notImported: z.array(z.string()) }),
  }),
  z.object({ success: z.literal(false), error: z.string() }),
]);

const failed = (error: string): ImportResult => ({ status: "failed", error });

export async function requestImport(
  file: Blob,
  ownerId: string,
  signal: AbortSignal,
  send: typeof fetch = fetch,
): Promise<ImportResult> {
  // Saves the upload; the server checks again.
  if (file.size > MAX_PDF_BYTES) return failed(TOO_BIG);

  let body: unknown;
  try {
    const response = await send("/api/profile/import", {
      method: "POST",
      headers: { "Content-Type": "application/pdf", [OWNER_HEADER]: ownerId },
      body: file,
      signal,
    });
    body = await response.json();
  } catch {
    // Offline, or a page from the host where the answer should be.
    body = null;
  }
  if (signal.aborted) return { status: "cancelled" };

  const reply = replySchema.safeParse(body);
  if (!reply.success) return failed(FAILED);
  return reply.data.success
    ? { status: "imported", data: reply.data.data }
    : failed(reply.data.error);
}
