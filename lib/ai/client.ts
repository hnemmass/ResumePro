import Anthropic from "@anthropic-ai/sdk";
import {
  recordUsage,
  reserveUsage,
  type UsageLimit,
  type UsagePurpose,
} from "@/lib/db/usage";
import { parseEnv } from "@/lib/env";
import { log } from "@/lib/log";
import { costUsd, type Model, type TokenUsage } from "./pricing";

const REQUEST_TIMEOUT_MS = 60_000;
/** A retry is a second paid request, so the user retries and it gets a row. */
const MAX_RETRIES = 0;

export type AiFailure =
  | "not_configured"
  | "limit"
  | "refused"
  | "cut_off"
  | "failed";

export class AiError extends Error {
  constructor(readonly reason: AiFailure) {
    super(`Claude call ${reason}`);
    this.name = "AiError";
  }
}

export type ClaudeCall = {
  userId: string;
  purpose: UsagePurpose;
  limit: UsageLimit;
  params: Anthropic.MessageCreateParamsNonStreaming & { model: Model };
};

function createSdk(): Anthropic {
  const apiKey = parseEnv(process.env).ANTHROPIC_API_KEY;
  if (!apiKey) throw new AiError("not_configured");

  return new Anthropic({
    apiKey,
    timeout: REQUEST_TIMEOUT_MS,
    maxRetries: MAX_RETRIES,
    // At "debug" the SDK prints request bodies, which hold resume text.
    logLevel: "off",
  });
}

function tokensOf(usage: Anthropic.Usage): TokenUsage {
  return {
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
  };
}

/** Never throws: the reply is already paid for, so the user still gets it. */
async function record(
  call: ClaudeCall,
  usageId: string,
  usage: Anthropic.Usage,
): Promise<void> {
  const tokens = tokensOf(usage);
  const cost = costUsd(call.params.model, tokens);
  try {
    await recordUsage(call.userId, usageId, { ...tokens, costUsd: cost });
  } catch (error) {
    // Not named "...Tokens": the logger redacts any field with "token" in it.
    log.error("usage not recorded", {
      userId: call.userId,
      usageId,
      model: call.params.model,
      input: tokens.inputTokens,
      output: tokens.outputTokens,
      cacheRead: tokens.cacheReadTokens,
      cacheWrite: tokens.cacheWriteTokens,
      costUsd: cost,
      cause: error instanceof Error ? error.name : "unknown",
    });
  }
}

/** Names and status only: an API error message can repeat what was sent. */
async function send(
  sdk: Anthropic,
  call: ClaudeCall,
): Promise<Anthropic.Message> {
  try {
    return await sdk.messages.create(call.params);
  } catch (error) {
    log.error("Claude request failed", {
      userId: call.userId,
      purpose: call.purpose,
      model: call.params.model,
      cause: error instanceof Error ? error.name : "unknown",
      status: (error as { status?: number }).status,
    });
    throw new AiError("failed");
  }
}

/**
 * The only way to call Claude: it holds the per-user limit and writes a usage
 * row for every call. A call with no reply shows no cost, though it may be billed. A refused or cut-off reply is an error.
 */
export async function callClaude(call: ClaudeCall): Promise<Anthropic.Message> {
  const sdk = createSdk();
  const usageId = await reserveUsage({
    userId: call.userId,
    purpose: call.purpose,
    model: call.params.model,
    limit: call.limit,
  });
  if (!usageId) throw new AiError("limit");

  const message = await send(sdk, call);
  await record(call, usageId, message.usage);

  const { stop_reason: stop } = message;
  if (stop === "refusal") throw new AiError("refused");
  if (stop === "max_tokens" || stop === "model_context_window_exceeded") {
    throw new AiError("cut_off");
  }
  return message;
}
