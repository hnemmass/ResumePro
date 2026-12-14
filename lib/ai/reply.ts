/** Reads a structured reply. What it holds is the user's, so it is never logged. */

import type { z } from "zod";
import type { UsagePurpose } from "@/lib/db/usage";
import { log } from "@/lib/log";
import { AiError, type ClaudeReply } from "./client";

/** Field names only, never values. */
export function unusable(
  userId: string,
  purpose: UsagePurpose,
  problem: string,
  error?: z.ZodError,
  reason: "failed" | "over_limits" = "failed",
): never {
  log.error(`${purpose} reply unusable`, {
    userId,
    problem,
    fields: error?.issues.slice(0, 5).map((issue) => issue.path.join(".")),
  });
  throw new AiError(reason);
}

const textOf = (blocks: ClaudeReply["content"]) =>
  blocks.map((block) => (block.type === "text" ? block.text : "")).join("");

/**
 * The reply's JSON. A model that took over partway may have carried on from the
 * first one's words or started again, so both readings are tried.
 */
function jsonOf({ content }: ClaudeReply): { value: unknown } | null {
  const handOver = content.map((block) => block.type).lastIndexOf("fallback");
  const readings = [textOf(content)];
  if (handOver >= 0) readings.push(textOf(content.slice(handOver + 1)));

  for (const reading of readings) {
    try {
      return { value: JSON.parse(reading) };
    } catch {
      // The parser's message quotes the text, so it is not logged.
    }
  }
  return null;
}

/** The reply as the schema's shape, or an `AiError`. */
export function readReply<T>(
  userId: string,
  purpose: UsagePurpose,
  message: ClaudeReply,
  schema: z.ZodType<T>,
): T {
  const json = jsonOf(message);
  if (!json) unusable(userId, purpose, "not_json");
  const reply = schema.safeParse(json.value);
  return reply.success
    ? reply.data
    : unusable(userId, purpose, "shape", reply.error);
}
