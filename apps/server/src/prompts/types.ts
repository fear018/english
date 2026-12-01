import type { z } from 'zod';
import type { LlmClient, LlmMessage, LlmRequest, LlmTier } from '../providers/llm/index.js';

export interface RenderedPrompt {
  system: string;
  messages: LlmMessage[];
}

/** A prompt as code. One file per purpose in `src/prompts`, bump `version` on every change. */
export interface PromptDefinition<Input, Output = string> {
  id: string;
  version: number;
  tier: LlmTier;
  maxTokens?: number;
  /** Request timeout override (ms) for long outputs. */
  timeoutMs?: number;
  /** Cache the system prompt (batch jobs that repeat a long system prompt). */
  cacheSystem?: boolean;
  render: (input: Input) => RenderedPrompt;
  /** Present for JSON prompts; the output is validated against it. */
  outputSchema?: z.ZodType<Output>;
}

export interface RunOptions {
  sessionId?: string;
  /** Overrides the purpose logged in llm_calls (defaults to the prompt id). */
  purpose?: string;
}

export function toRequest<Input, Output>(
  prompt: PromptDefinition<Input, Output>,
  input: Input,
  options: RunOptions = {},
): LlmRequest {
  const rendered = prompt.render(input);
  return {
    purpose: options.purpose ?? prompt.id,
    tier: prompt.tier,
    system: rendered.system,
    messages: rendered.messages,
    ...(prompt.maxTokens !== undefined ? { maxTokens: prompt.maxTokens } : {}),
    ...(prompt.timeoutMs !== undefined ? { timeoutMs: prompt.timeoutMs } : {}),
    ...(prompt.cacheSystem ? { cacheSystem: true } : {}),
    ...(options.sessionId ? { sessionId: options.sessionId } : {}),
  };
}

export function runTextPrompt<Input>(
  llm: LlmClient,
  prompt: PromptDefinition<Input>,
  input: Input,
  options?: RunOptions,
): Promise<string> {
  return llm.complete(toRequest(prompt, input, options));
}

export function streamTextPrompt<Input>(
  llm: LlmClient,
  prompt: PromptDefinition<Input>,
  input: Input,
  options?: RunOptions,
): AsyncIterable<string> {
  return llm.stream(toRequest(prompt, input, options));
}

export function runJsonPrompt<Input, Output>(
  llm: LlmClient,
  prompt: PromptDefinition<Input, Output>,
  input: Input,
  options?: RunOptions,
): Promise<Output> {
  if (!prompt.outputSchema) {
    throw new Error(`Prompt ${prompt.id} has no output schema`);
  }
  return llm.completeJson(toRequest(prompt, input, options), prompt.outputSchema);
}

/** Deterministic text form of a rendered prompt, used for snapshot tests. */
export function formatPromptSnapshot<Input, Output>(
  prompt: PromptDefinition<Input, Output>,
  input: Input,
): string {
  const rendered = prompt.render(input);
  const parts = [
    `# ${prompt.id} v${prompt.version} (${prompt.tier})`,
    '## system',
    rendered.system,
    ...rendered.messages.flatMap((message) => [`## ${message.role}`, message.content]),
  ];
  return parts.join('\n\n');
}
