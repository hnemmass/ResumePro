import { describe, expect, test, vi } from "vitest";
import { requestPdf } from "@/lib/tailoring/pdf-request";

const answering = (response: Response) => vi.fn().mockResolvedValue(response);

const pdf = (disposition: string) =>
  new Response("%PDF-1.7", {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": disposition },
  });

describe("asking for a version's PDF", () => {
  test("hands back the file and its name", async () => {
    const send = answering(pdf('attachment; filename="Sam-Rivera-resume.pdf"'));

    const result = await requestPdf("v1", send);

    expect(send).toHaveBeenCalledWith("/api/resumes/v1/pdf", { cache: "no-store" });
    expect(result).toMatchObject({ status: "ready", name: "Sam-Rivera-resume.pdf" });
    expect(result.status === "ready" && (await result.file.text())).toBe("%PDF-1.7");
  });

  test("keeps the person's own spelling of their name", async () => {
    const send = answering(
      pdf("attachment; filename=\"ukasz-resume.pdf\"; filename*=UTF-8''%C5%81ukasz-resume.pdf"),
    );

    await expect(requestPdf("v1", send)).resolves.toMatchObject({ name: "Łukasz-resume.pdf" });
  });

  test("passes on why it was refused", async () => {
    const send = answering(
      Response.json({ success: false, data: null, error: "Wait a minute." }, { status: 429 }),
    );

    await expect(requestPdf("v1", send)).resolves.toEqual({
      status: "failed",
      error: "Wait a minute.",
    });
  });

  test.each([
    ["the server can't be reached", vi.fn().mockRejectedValue(new TypeError("offline"))],
    ["the host answers with its own page", answering(new Response("<html>", { status: 504 }))],
    ["a success holds no PDF", answering(new Response("<html>"))],
  ])("says to try again when %s", async (_, send) => {
    await expect(requestPdf("v1", send)).resolves.toEqual({
      status: "failed",
      error: "We couldn't download your PDF. Check your connection and try again.",
    });
  });
});
