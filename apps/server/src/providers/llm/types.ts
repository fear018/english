import type { z } from 'zod';

/** fast = LLM_MODEL_FAST (dialog, hints, classification); main = LLM_MODEL_MAIN (analysis). */
export type LlmTier = 'fast' | 'main';

export interface LlmMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface LlmRequest {
  /** Short id of what the call is for, logged in llm_calls (e.g. `partner_reply`). */
  purpose: string;
  tier: LlmTier;
  system: string;
  messages: LlmMessage[];
  maxTokens?: number;
  /** Overrides the tier's request timeout (long batch outputs on the fast tier). */
  timeoutMs?: number;
  /** Mark the system prompt for prompt caching (long, identical system prompts in batch jobs). */
  cacheSystem?: boolean;
  sessionId?: string;
}

export interface LlmClient {
  complete(request: LlmRequest): Promise<string>;
  /** Yields text deltas as they arrive. */
  stream(request: LlmRequest): AsyncIterable<string>;
  /** Asks for JSON, validates it with zod and retries once with a repair instruction. */
  completeJson<T>(request: LlmRequest, schema: z.ZodType<T>): Promise<T>;
}

export interface LlmUsage {
  inputTokens: number;
  outputTokens: number;
}

/** A request with the concrete model resolved from the tier. */
export interface ResolvedLlmRequest extends LlmRequest {
  model: string;
  maxTokens: number;
}

export interface LlmCompletion {
  text: string;
  usage: LlmUsage;
}

export interface LlmStreamResult {
  deltas: AsyncIterable<string>;
  /** Resolves after the stream finished. */
  usage: Promise<LlmUsage>;
}

/** Raw model access. Logging, JSON validation and repair live in LlmService. */
export interface LlmTransport {
  complete(request: ResolvedLlmRequest): Promise<LlmCompletion>;
  stream(request: ResolvedLlmRequest): LlmStreamResult;
}

export interface LlmCallLogEntry {
  purpose: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  success: boolean;
  errorMessage?: string;
  sessionId?: string;
}

export interface LlmCallLogger {
  log(entry: LlmCallLogEntry): Promise<void>;
}

export class LlmJsonError extends Error {
  constructor(
    message: string,
    readonly rawOutput: string,
  ) {
    super(message);
    this.name = 'LlmJsonError';
  }
}

export class LlmRefusalError extends Error {
  constructor(readonly category: string | null) {
    super(`Model declined the request${category ? ` (${category})` : ''}`);
    this.name = 'LlmRefusalError';
  }
}
