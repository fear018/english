import type { z } from 'zod';
import { jsonInstruction, parseJsonOutput } from './json.js';
import {
  LlmJsonError,
  type LlmCallLogger,
  type LlmClient,
  type LlmCompletion,
  type LlmRequest,
  type LlmTier,
  type LlmTransport,
  type ResolvedLlmRequest,
} from './types.js';

export interface LlmServiceOptions {
  transport: LlmTransport;
  logger: LlmCallLogger;
  models: Record<LlmTier, string>;
  defaultMaxTokens?: Record<LlmTier, number>;
  /** Called when writing to llm_calls fails. Logging must never break a call. */
  onLogError?: (error: unknown) => void;
  now?: () => number;
}

const DEFAULT_MAX_TOKENS: Record<LlmTier, number> = { fast: 1024, main: 16000 };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** LlmClient on top of a transport: resolves models, logs every call, validates JSON. */
export class LlmService implements LlmClient {
  private readonly now: () => number;

  constructor(private readonly options: LlmServiceOptions) {
    this.now = options.now ?? (() => performance.now());
  }

  private resolve(request: LlmRequest): ResolvedLlmRequest {
    const maxTokens =
      request.maxTokens ?? (this.options.defaultMaxTokens ?? DEFAULT_MAX_TOKENS)[request.tier];
    return { ...request, model: this.options.models[request.tier], maxTokens };
  }

  private async log(
    request: ResolvedLlmRequest,
    startedAt: number,
    result: { usage?: { inputTokens: number; outputTokens: number }; error?: unknown },
  ): Promise<void> {
    try {
      await this.options.logger.log({
        purpose: request.purpose,
        model: request.model,
        inputTokens: result.usage?.inputTokens ?? 0,
        outputTokens: result.usage?.outputTokens ?? 0,
        latencyMs: Math.round(this.now() - startedAt),
        success: result.error === undefined,
        ...(result.error !== undefined ? { errorMessage: errorMessage(result.error) } : {}),
        ...(request.sessionId ? { sessionId: request.sessionId } : {}),
      });
    } catch (error) {
      this.options.onLogError?.(error);
    }
  }

  private async completeResolved(request: ResolvedLlmRequest): Promise<LlmCompletion> {
    const startedAt = this.now();
    try {
      const completion = await this.options.transport.complete(request);
      await this.log(request, startedAt, { usage: completion.usage });
      return completion;
    } catch (error) {
      await this.log(request, startedAt, { error });
      throw error;
    }
  }

  async complete(request: LlmRequest): Promise<string> {
    const completion = await this.completeResolved(this.resolve(request));
    return completion.text;
  }

  async *stream(request: LlmRequest): AsyncIterable<string> {
    const resolved = this.resolve(request);
    const startedAt = this.now();
    const result = this.options.transport.stream(resolved);
    try {
      for await (const delta of result.deltas) {
        yield delta;
      }
      const usage = await result.usage;
      await this.log(resolved, startedAt, { usage });
    } catch (error) {
      result.usage.catch(() => undefined);
      await this.log(resolved, startedAt, { error });
      throw error;
    }
  }

  async completeJson<T>(request: LlmRequest, schema: z.ZodType<T>): Promise<T> {
    const base = this.resolve({
      ...request,
      system: `${request.system}\n\n${jsonInstruction(schema)}`,
    });

    const first = await this.completeResolved(base);
    const firstParse = parseJsonOutput(first.text, schema);
    if (firstParse.ok) return firstParse.value;

    const repair: ResolvedLlmRequest = {
      ...base,
      purpose: `${request.purpose}:repair`,
      messages: [
        ...base.messages,
        { role: 'assistant', content: first.text },
        {
          role: 'user',
          content: `Your previous reply was not valid:\n${firstParse.error}\nReply again with only the corrected JSON.`,
        },
      ],
    };
    const second = await this.completeResolved(repair);
    const secondParse = parseJsonOutput(second.text, schema);
    if (secondParse.ok) return secondParse.value;

    throw new LlmJsonError(
      `Invalid JSON for ${request.purpose} after repair: ${secondParse.error}`,
      second.text,
    );
  }
}
