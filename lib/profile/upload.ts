/** Reads an uploaded PDF from a request, holding no more of it than allowed. */

/** Vercel refuses request bodies over 4.5 MB. */
export const MAX_PDF_BYTES = 4 * 1024 * 1024;

export type PdfUpload =
  | { ok: true; pdf: Uint8Array }
  | { ok: false; problem: "too_big" | "not_pdf" };

const PDF_START = "%PDF-";

/** Null once the body passes the limit; the rest of it is not read. */
async function readCapped(
  body: ReadableStream<Uint8Array>,
): Promise<Uint8Array | null> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let part = await reader.read();
  while (!part.done) {
    size += part.value.byteLength;
    if (size > MAX_PDF_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(part.value);
    part = await reader.read();
  }
  return Buffer.concat(chunks);
}

/** The type is told by the first bytes: the name and header are the sender's. */
export async function readPdf(request: Request): Promise<PdfUpload> {
  if (Number(request.headers.get("content-length")) > MAX_PDF_BYTES) {
    return { ok: false, problem: "too_big" };
  }
  if (!request.body) return { ok: false, problem: "not_pdf" };

  const pdf = await readCapped(request.body);
  if (!pdf) return { ok: false, problem: "too_big" };

  const start = new TextDecoder().decode(pdf.subarray(0, PDF_START.length));
  return start === PDF_START ? { ok: true, pdf } : { ok: false, problem: "not_pdf" };
}
