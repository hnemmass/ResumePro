import Anthropic from "@anthropic-ai/sdk";
import {
  recordUsage,
  reserveUsage,
  usageLimitReached,
  type UsageLimit,
  type UsagePurpose,
} from "@/lib/db/usage";
import { parseEnv } from "@/lib/env";
import { log } from "@/lib/log";
import { costUsd, type Model, type TokenUsage } from "./pricing";

export const REQUEST_TIMEOUT_MS = 60_000;
/** Counting is quick, and the user is waiting for the call after it. */
export const COUNT_TIMEOUT_MS = 10_000;
/** A retry is a second paid request, so the user retries and it gets a row. */
const MAX_RETRIES = 0;

export type AiFailure =
  | "not_configured"
  | "limit"
  | "refused"
  | "cut_off"
  | "too_long"
  | "over_limits"
  | "busy"
  | "unreadable"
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
function logFailure(
  message: string,
  userId: string,
  purpose: UsagePurpose,
  model: Model,
  error: unknown,
): number | undefined {
  // An error type and request id, never the message.
  const { status, type, requestID } = error as {
    status?: number;
    type?: string | null;
    requestID?: string | null;
  };
  log.error(message, {
    userId,
    purpose,
    model,
    cause: error instanceof Error ? error.name : "unknown",
    status,
    errorType: type,
    requestID,
  });
  return status;
}

async function send(
  sdk: Anthropic,
  call: ClaudeCall,
): Promise<Anthropic.Message> {
  try {
    return await sdk.messages.create(call.params);
  } catch (error) {
    const { userId, purpose, params } = call;
    logFailure("Claude request failed", userId, purpose, params.model, error);
    throw new AiError("failed");
  }
}

/** The API's answers to a file it cannot open or that is too large for it. */
const UNREADABLE_STATUS = [400, 413];

/**
 * How large a request would be. Free, so it writes no usage row and is asked
 * before anything is paid for.
 */
export async function countInputTokens(
  { userId, purpose, params }: Omit<ClaudeCall, "limit">,
  signal?: AbortSignal,
): Promise<number> {
  const sdk = createSdk();
  const { model, system, messages, output_config } = params;
  try {
    const { input_tokens } = await sdk.messages.countTokens(
      { model, system, messages, output_config },
      { timeout: COUNT_TIMEOUT_MS, signal },
    );
    return input_tokens;
  } catch (error) {
    const status = logFailure("Claude token count failed", userId, purpose, model, error);
    const unreadable = status !== undefined && UNREADABLE_STATUS.includes(status);
    throw new AiError(unreadable ? "unreadable" : "failed");
  }
}

/**
 * The only way to pay for a call to Claude: it holds the usage limits and writes a usage
 * row for every call. A call with no reply shows no cost, though it may be billed. A refused or cut-off reply is an error.
 */
export async function callClaude(call: ClaudeCall): Promise<Anthropic.Message> {
  const sdk = createSdk();
  const reservation = await reserveUsage({
    userId: call.userId,
    purpose: call.purpose,
    model: call.params.model,
    limit: call.limit,
  });
  if ("reached" in reservation) throw new AiError(reservation.reached);

  const message = await send(sdk, call);
  await record(call, reservation.usageId, message.usage);

  const { stop_reason: stop } = message;
  if (stop === "refusal") throw new AiError("refused");
  if (stop === "max_tokens" || stop === "model_context_window_exceeded") {
    throw new AiError("cut_off");
  }
  return message;
}

/**
 * `callClaude` for a request whose size the user sets: nothing is sent when a
 * limit is reached, and nothing is paid for when it is too large. Cancelling
 * stops it only until the paid call starts.
 */
export async function callWithinLimits(
  call: ClaudeCall,
  maxInputTokens: number,
  signal?: AbortSignal,
): Promise<Anthropic.Message> {
  // Before anything is sent, the free count included.
  const reached = await usageLimitReached(call.userId, call.purpose, call.limit);
  if (reached) throw new AiError(reached);
  if ((await countInputTokens(call, signal)) > maxInputTokens) {
    throw new AiError("too_long");
  }
  signal?.throwIfAborted();
  return callClaude(call);
}
