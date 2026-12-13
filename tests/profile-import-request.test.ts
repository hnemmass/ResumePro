import { describe, expect, test, vi } from "vitest";
import { emptyProfile, isBlankProfile } from "@/lib/profile/empty";
import { MAX_PDF_BYTES, requestImport } from "@/lib/profile/import-request";

const pdf = () => new Blob(["%PDF-1.7"], { type: "application/pdf" });
const OWNER = "user_1";
const signal = () => new AbortController().signal;
const answering = (body: unknown, status = 200) =>
  vi.fn<typeof fetch>(async () => Response.json(body, { status }));

const draft = () => ({
  profile: {
    ...emptyProfile(),
    contact: { fullName: "Sam Rivera", email: "", links: [] },
  },
  notImported: ["Volunteering: food bank"],
});

describe("asking for an import", () => {
  test("sends the file as the body and returns the draft", async () => {
    // Arrange
    const send = answering({ success: true, data: draft(), error: null });
    const file = pdf();
    const stop = signal();

    // Act
    const result = await requestImport(file, OWNER, stop, send);

    // Assert
    expect(result).toEqual({ status: "imported", data: draft() });
    expect(send).toHaveBeenCalledWith("/api/profile/import", {
      method: "POST",
      headers: { "Content-Type": "application/pdf", "X-Profile-Owner": OWNER },
      body: file,
      signal: stop,
    });
  });

  test("passes on the server's reason for refusing", async () => {
    const send = answering(
      { success: false, data: null, error: "Upload a PDF file." },
      415,
    );

    const result = await requestImport(pdf(), OWNER, signal(), send);

    expect(result).toEqual({ status: "failed", error: "Upload a PDF file." });
  });

  test("does not send a file that is over the size limit", async () => {
    const send = answering({});
    const file = new Blob([new Uint8Array(MAX_PDF_BYTES + 1)]);

    const result = await requestImport(file, OWNER, signal(), send);

    expect(result).toEqual({ status: "failed", error: "That file is over 4 MB." });
    expect(send).not.toHaveBeenCalled();
  });

  test.each([
    ["a page instead of an answer", async () => new Response("<html>", { status: 504 })],
    ["an answer of the wrong shape", async () => Response.json({ success: true, data: {} })],
    ["no answer at all", async () => Promise.reject(new TypeError("offline"))],
  ])("fails plainly on %s", async (_case, send) => {
    const result = await requestImport(pdf(), OWNER, signal(), send);

    expect(result).toEqual({
      status: "failed",
      error: "We couldn't import your resume. Check your connection and try again.",
    });
  });

  test("reports a cancelled import, not a failed one", async () => {
    const stop = new AbortController();
    const send = async () => {
      stop.abort();
      throw new DOMException("aborted", "AbortError");
    };

    const result = await requestImport(pdf(), OWNER, stop.signal, send);

    expect(result).toEqual({ status: "cancelled" });
  });

  test("drops a draft that arrives after cancelling", async () => {
    const stop = new AbortController();
    const send = async () => {
      stop.abort();
      return Response.json({ success: true, data: draft(), error: null });
    };

    const result = await requestImport(pdf(), OWNER, stop.signal, send);

    expect(result).toEqual({ status: "cancelled" });
  });
});

describe("a blank profile", () => {
  test("is what a new user has", () => {
    expect(isBlankProfile(emptyProfile())).toBe(true);
  });

  test.each([
    ["a name", { contact: { fullName: "Sam", email: "", links: [] } }],
    ["a phone", { contact: { fullName: "", email: "", phone: "1", links: [] } }],
    ["a link", { contact: { fullName: "", email: "", links: ["a.example"] } }],
    ["a summary", { summary: { id: "s1", text: "Coordinator." } }],
    ["a skill", { skills: [{ id: "k1", name: "Planning" }] }],
  ])("is not one with %s", (_case, changes) => {
    expect(isBlankProfile({ ...emptyProfile(), ...changes })).toBe(false);
  });
});
