/** Reads a structured reply. What it holds is the user's, so it is never logged. */

import type Anthropic from "@anthropic-ai/sdk";
import type { z } from "zod";
import type { UsagePurpose } from "@/lib/db/usage";
import { log } from "@/lib/log";
import { AiError } from "./client";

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

/** The reply as the schema's shape, or an `AiError`. */
export function readReply<T>(
  userId: string,
  purpose: UsagePurpose,
  message: Anthropic.Message,
  schema: z.ZodType<T>,
): T {
  const written = message.content
    .map((block) => (block.type === "text" ? block.text : ""))
    .join("");
  let json: unknown;
  try {
    json = JSON.parse(written);
  } catch {
    // The parser's message quotes the text, so it is not logged.
    unusable(userId, purpose, "not_json");
  }
  const reply = schema.safeParse(json);
  return reply.success
    ? reply.data
    : unusable(userId, purpose, "shape", reply.error);
}
