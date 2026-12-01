import Anthropic from '@anthropic-ai/sdk';
import {
  LlmRefusalError,
  type LlmCompletion,
  type LlmStreamResult,
  type LlmTransport,
  type LlmUsage,
  type ResolvedLlmRequest,
} from './types.js';

type CreateParams = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;

/** Models that support server-side refusal fallbacks (`fallbacks: "default"`). */
const FALLBACK_MODELS = new Set([
  'claude-fable-5-2',
  'claude-fable-5-1',
  'claude-opus-5-5',
  'claude-opus-5',
  'claude-sonnet-5-5',
]);
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

export interface AnthropicTransportOptions {
  apiKey: string;
  /** SDK retries 408/409/429/5xx and connection errors with backoff. */
  maxRetries?: number;
  timeoutMs?: Record<'fast' | 'main', number>;
}

/**
 * Builds request params per tier.
 * fast: lowest latency (effort low, thinking off on Haiku models, where it is allowed at effort <= high).
 * main: thorough analysis (effort high, adaptive thinking by default on current models).
 */
export function buildParams(request: ResolvedLlmRequest): CreateParams {
  const params: CreateParams = {
    model: request.model,
    max_tokens: request.maxTokens,
    system: request.cacheSystem
      ? [{ type: 'text', text: request.system, cache_control: { type: 'ephemeral' } }]
      : request.system,
    messages: request.messages.map((message) => ({
      role: message.role,
      content: message.content,
    })),
  };
  if (request.tier === 'fast') {
    params.output_config = { effort: 'low' };
    if (request.model.startsWith('claude-haiku')) {
      params.thinking = { type: 'disabled' };
    }
  } else {
    params.output_config = { effort: 'high' };
  }
  if (FALLBACK_MODELS.has(request.model)) {
    params.betas = [FALLBACK_BETA];
    params.fallbacks = 'default';
  }
  return params;
}

function usageOf(message: Anthropic.Beta.Messages.BetaMessage): LlmUsage {
  return {
    inputTokens:
      message.usage.input_tokens +
      (message.usage.cache_read_input_tokens ?? 0) +
      (message.usage.cache_creation_input_tokens ?? 0),
    outputTokens: message.usage.output_tokens,
  };
}

function textOf(message: Anthropic.Beta.Messages.BetaMessage): string {
  if (message.stop_reason === 'refusal') {
    throw new LlmRefusalError(message.stop_details?.category ?? null);
  }
  return message.content
    .flatMap((block) => (block.type === 'text' ? [block.text] : []))
    .join('')
    .trim();
}

export class AnthropicTransport implements LlmTransport {
  private readonly client: Anthropic;
  private readonly timeoutMs: Record<'fast' | 'main', number>;

  constructor(options: AnthropicTransportOptions) {
    this.client = new Anthropic({ apiKey: options.apiKey, maxRetries: options.maxRetries ?? 3 });
    this.timeoutMs = options.timeoutMs ?? { fast: 20_000, main: 180_000 };
  }

  async complete(request: ResolvedLlmRequest): Promise<LlmCompletion> {
    const message = await this.client.beta.messages.create(buildParams(request), {
      timeout: request.timeoutMs ?? this.timeoutMs[request.tier],
    });
    return { text: textOf(message), usage: usageOf(message) };
  }

  stream(request: ResolvedLlmRequest): LlmStreamResult {
    const stream = this.client.beta.messages.stream(buildParams(request), {
      timeout: request.timeoutMs ?? this.timeoutMs[request.tier],
    });
    const usage = stream.finalMessage().then((message) => {
      textOf(message); // throws on refusal
      return usageOf(message);
    });
    async function* deltas(): AsyncIterable<string> {
      for await (const event of stream) {
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
          yield event.delta.text;
        }
      }
    }
    return { deltas: deltas(), usage };
  }
}
