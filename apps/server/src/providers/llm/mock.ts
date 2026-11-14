import type {
  LlmCompletion,
  LlmStreamResult,
  LlmTransport,
  LlmUsage,
  ResolvedLlmRequest,
} from './types.js';

/** Returns the scripted text for a request, or undefined to fall through. */
export type MockResponder = (request: ResolvedLlmRequest) => string | undefined;

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

/** Splits text into word-sized chunks, keeping whitespace, to simulate streaming. */
export function chunkText(text: string): string[] {
  return text.match(/\S+\s*|\s+/g) ?? [];
}

/**
 * Scripted transport for tests and MOCK_PROVIDERS=true.
 * Resolution order: queued responses, purpose handlers, default responder.
 */
export class MockLlmTransport implements LlmTransport {
  readonly calls: ResolvedLlmRequest[] = [];
  private readonly queue: string[] = [];
  private readonly handlers = new Map<string, MockResponder>();

  constructor(private readonly fallback: MockResponder = () => 'OK.') {}

  /** Responses returned in order before any handler is consulted. */
  enqueue(...responses: string[]): this {
    this.queue.push(...responses);
    return this;
  }

  /** Handler for a purpose. `foo` also matches `foo:repair`. */
  on(purpose: string, responder: MockResponder | string): this {
    this.handlers.set(purpose, typeof responder === 'string' ? () => responder : responder);
    return this;
  }

  private respond(request: ResolvedLlmRequest): string {
    this.calls.push(request);
    const queued = this.queue.shift();
    if (queued !== undefined) return queued;
    const handler =
      this.handlers.get(request.purpose) ?? this.handlers.get(request.purpose.split(':')[0] ?? '');
    const handled = handler?.(request);
    if (handled !== undefined) return handled;
    return this.fallback(request) ?? 'OK.';
  }

  private usage(request: ResolvedLlmRequest, text: string): LlmUsage {
    const input = request.system + request.messages.map((m) => m.content).join('\n');
    return { inputTokens: estimateTokens(input), outputTokens: estimateTokens(text) };
  }

  complete(request: ResolvedLlmRequest): Promise<LlmCompletion> {
    const text = this.respond(request);
    return Promise.resolve({ text, usage: this.usage(request, text) });
  }

  stream(request: ResolvedLlmRequest): LlmStreamResult {
    const text = this.respond(request);
    async function* deltas(): AsyncIterable<string> {
      for (const chunk of chunkText(text)) {
        await Promise.resolve();
        yield chunk;
      }
    }
    return { deltas: deltas(), usage: Promise.resolve(this.usage(request, text)) };
  }
}
