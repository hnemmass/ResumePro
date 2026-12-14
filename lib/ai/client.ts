import Anthropic from "@anthropic-ai/sdk";
import {
  recordDeclinedAttempt,
  recordUsage,
  reserveUsage,
  usageLimitReached,
  type UsageLimit,
  type UsagePurpose,
} from "@/lib/db/usage";
import { parseEnv } from "@/lib/env";
import { log } from "@/lib/log";
import {
  costUsd,
  FALLBACKS,
  isModel,
  type Model,
  type TokenUsage,
} from "./pricing";

export const REQUEST_TIMEOUT_MS = 60_000;
/** Counting is quick, and the user is waiting for the call after it. */
export const COUNT_TIMEOUT_MS = 10_000;
/** A writing call thinks for longer, and its function is cut off at 300 s. */
export const WRITING_TIMEOUT_MS = 240_000;
const FALLBACK_BETA = "server-side-fallback-2026-07-01";
/** Refusals billed even when nothing was written. */
const BILLED_UNSEEN = ["bio", "frontier_llm", "reasoning_extraction"];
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

export type ClaudeReply = Anthropic.Message | Anthropic.Beta.BetaMessage;

export type ClaudeCall = {
  userId: string;
  purpose: UsagePurpose;
  limit: UsageLimit;
  params: Anthropic.MessageCreateParamsNonStreaming & { model: Model };
  /** For a call that is not streamed and has less than the usual time. */
  timeoutMs?: number;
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

type Usage = Anthropic.Usage | Anthropic.Beta.BetaUsage;
type Counted = Pick<
  Anthropic.Usage,
  | "input_tokens"
  | "output_tokens"
  | "cache_read_input_tokens"
  | "cache_creation_input_tokens"
>;
type Attempt = TokenUsage & { model: Model; costUsd: number };

function tokensOf(usage: Counted): TokenUsage {
  return {
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
  };
}

/** One entry for each model that ran. Without fallbacks, only the reply's. */
function runsOf(usage: Usage) {
  const iterations = "iterations" in usage ? usage.iterations : null;
  return (iterations ?? []).flatMap((entry) =>
    entry.type === "message" || entry.type === "fallback_message"
      ? [entry]
      : [],
  );
}

/**
 * Why each attempt was declined, in order. `undefined` when it was not, or when
 * the reply does not say.
 */
function declinesOf(reply: ClaudeReply, runs: number) {
  const handOvers = reply.content.flatMap((block) =>
    block.type === "fallback" ? [block.trigger.category] : [],
  );
  return Array.from({ length: runs }, (_, index) => {
    if (index < runs - 1) return handOvers[index];
    if (reply.stop_reason !== "refusal") return undefined;
    return reply.stop_details?.category;
  });
}

/** What each model that ran is billed. The last gave the reply. */
function attemptsOf(call: ClaudeCall, reply: ClaudeReply): Attempt[] {
  const runs = runsOf(reply.usage);
  const ran = runs.length
    ? runs.map((run) => ({ model: run.model, usage: run as Counted }))
    : [{ model: reply.model, usage: reply.usage as Counted }];
  const declines = declinesOf(reply, ran.length);

  return ran.map(({ model: name, usage }, index) => {
    const model = name && isModel(name) ? name : call.params.model;
    const tokens = tokensOf(usage);
    const category = declines[index];
    const free =
      tokens.outputTokens === 0 &&
      category !== undefined &&
      !BILLED_UNSEEN.includes(category ?? "");
    return { ...tokens, model, costUsd: free ? 0 : costUsd(model, tokens) };
  });
}

/** Never throws: the reply is already paid for, so the user still gets it. */
async function save(
  call: ClaudeCall,
  usageId: string,
  attempt: Attempt,
  write: () => Promise<void>,
): Promise<void> {
  try {
    await write();
  } catch (error) {
    // Not named "...Tokens": the logger redacts any field with "token" in it.
    log.error("usage not recorded", {
      userId: call.userId,
      usageId,
      model: attempt.model,
      input: attempt.inputTokens,
      output: attempt.outputTokens,
      cacheRead: attempt.cacheReadTokens,
      cacheWrite: attempt.cacheWriteTokens,
      costUsd: attempt.costUsd,
      cause: error instanceof Error ? error.name : "unknown",
    });
  }
}

/** The reply's attempt fills the reserved row, and each declined one adds one. */
async function record(
  call: ClaudeCall,
  usageId: string,
  reply: ClaudeReply,
): Promise<void> {
  const attempts = attemptsOf(call, reply);
  const served = attempts[attempts.length - 1];
  const { userId, purpose } = call;

  await save(call, usageId, served, () => recordUsage(userId, usageId, served));
  for (const declined of attempts.slice(0, -1)) {
    log.warn("Claude fallback used", {
      userId,
      purpose,
      from: declined.model,
      to: served.model,
    });
    await save(call, usageId, declined, () =>
      recordDeclinedAttempt(userId, purpose, declined),
    );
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

/** What the API had counted when a stream began: kept if it then breaks off. */
type Started = Pick<Anthropic.Beta.BetaMessage, "model" | "usage">;

/**
 * A writing model is streamed, so that a long reply does not time out, and is
 * given a model to hand a declined request to.
 */
function request(
  sdk: Anthropic,
  { params, timeoutMs }: ClaudeCall,
  onStart: (started: Started) => void,
): Promise<ClaudeReply> {
  const fallback = FALLBACKS[params.model];
  if (!fallback) {
    return timeoutMs
      ? sdk.messages.create(params, { timeout: timeoutMs })
      : sdk.messages.create(params);
  }

  const stream = sdk.beta.messages.stream(
    { ...params, betas: [FALLBACK_BETA], fallbacks: [{ model: fallback }] },
    { signal: AbortSignal.timeout(WRITING_TIMEOUT_MS) },
  );
  stream.on("streamEvent", (event) => {
    if (event.type === "message_start") onStart(event.message);
  });
  return stream.finalMessage();
}

/** Records what is known of a broken-off call, which may well be billed. */
async function send(
  sdk: Anthropic,
  call: ClaudeCall,
  usageId: string,
): Promise<ClaudeReply> {
  let started: Started | undefined;
  try {
    return await request(sdk, call, (message) => {
      started = message;
    });
  } catch (error) {
    const { userId, purpose, params } = call;
    logFailure("Claude request failed", userId, purpose, params.model, error);
    if (started) await recordStarted(call, usageId, started);
    throw new AiError("failed");
  }
}

/** Input is counted by then. What was written after is not. */
async function recordStarted(
  call: ClaudeCall,
  usageId: string,
  { model: name, usage }: Started,
): Promise<void> {
  const model = isModel(name) ? name : call.params.model;
  const tokens = tokensOf(usage);
  const attempt = { ...tokens, model, costUsd: costUsd(model, tokens) };

  await save(call, usageId, attempt, () =>
    recordUsage(call.userId, usageId, attempt),
  );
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
 * row for every call. A call with no reply shows the cost the API had counted by
 * then, if any, though more may be billed. A refused or cut-off reply is an error.
 */
export async function callClaude(call: ClaudeCall): Promise<ClaudeReply> {
  const sdk = createSdk();
  const reservation = await reserveUsage({
    userId: call.userId,
    purpose: call.purpose,
    model: call.params.model,
    limit: call.limit,
  });
  if ("reached" in reservation) throw new AiError(reservation.reached);

  const message = await send(sdk, call, reservation.usageId);
  await record(call, reservation.usageId, message);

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
): Promise<ClaudeReply> {
  // Before anything is sent, the free count included.
  const reached = await usageLimitReached(call.userId, call.purpose, call.limit);
  if (reached) throw new AiError(reached);
  if ((await countInputTokens(call, signal)) > maxInputTokens) {
    throw new AiError("too_long");
  }
  signal?.throwIfAborted();
  return callClaude(call);
}
