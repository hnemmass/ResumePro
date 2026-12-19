/** Asks for a version's PDF from the browser. */

export type PdfResult =
  | { status: "ready"; file: Blob; name: string }
  | { status: "failed"; error: string };

const FAILED = "We couldn't download your PDF. Check your connection and try again.";

/** The person's own spelling where the header has it, else the plain name. */
function nameIn(disposition: string): string {
  const full = /filename\*=UTF-8''([^;]+)/.exec(disposition)?.[1];
  if (full) return decodeURIComponent(full);
  return /filename="([^"]+)"/.exec(disposition)?.[1] ?? "resume.pdf";
}

export async function requestPdf(
  resumeId: string,
  send: typeof fetch = fetch,
): Promise<PdfResult> {
  try {
    const response = await send(`/api/resumes/${encodeURIComponent(resumeId)}/pdf`, {
      cache: "no-store",
    });
    if (response.ok && response.headers.get("content-type") === "application/pdf") {
      return {
        status: "ready",
        file: await response.blob(),
        name: nameIn(response.headers.get("content-disposition") ?? ""),
      };
    }
    const body = (await response.json()) as { error?: unknown } | null;
    if (typeof body?.error === "string") return { status: "failed", error: body.error };
  } catch {
    // Offline, or a page from the host where the answer should be.
  }
  return { status: "failed", error: FAILED };
}
