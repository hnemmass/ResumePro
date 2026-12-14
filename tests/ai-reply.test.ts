import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";
import type { ClaudeReply } from "@/lib/ai/client";
import { readReply } from "@/lib/ai/reply";

const schema = z.object({ a: z.string() });
const text = (value: string) => ({ type: "text", text: value });
const handOver = { type: "fallback" };

const read = (content: object[]) =>
  readReply("user-1", "tailoring", { content } as ClaudeReply, schema);

beforeEach(() => {
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("a reply a fallback model finished", () => {
  test("is read whole when the second model carried on", () => {
    const content = [text('{"a":"hel'), handOver, text('lo"}')];

    expect(read(content)).toEqual({ a: "hello" });
  });

  test("is read from the last hand-over when the second model started again", () => {
    const content = [text('{"a":"hel'), handOver, text('{"a":"hello"}')];

    expect(read(content)).toEqual({ a: "hello" });
  });

  test("is refused when neither way gives JSON", () => {
    const content = [text('{"a":'), handOver, text("sorry")];

    expect(() => read(content)).toThrow(/failed/);
  });
});
