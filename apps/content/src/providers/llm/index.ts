import type { AppConfig } from '../../config/index.js';
import { AnthropicTransport } from './anthropic.js';
import { LlmService } from './service.js';
import type { LlmCallLogger } from './types.js';

export * from './types.js';
export { LlmService } from './service.js';
export { MockLlmTransport } from './mock.js';
export { FileLlmCallLogger, MemoryLlmCallLogger } from './logger.js';

export interface CreateLlmOptions {
  logger: LlmCallLogger;
  onLogError?: (error: unknown) => void;
}

/** Real Claude client for the content scripts. Throws when ANTHROPIC_API_KEY is missing. */
export function createLlmClient(config: AppConfig, options: CreateLlmOptions): LlmService {
  const apiKey = config.llm.anthropicApiKey;
  if (!apiKey) {
    throw new Error(
      'ANTHROPIC_API_KEY is not set. It is only needed to generate content (stories, translations, grammar).',
    );
  }
  return new LlmService({
    transport: new AnthropicTransport({ apiKey }),
    logger: options.logger,
    models: { fast: config.llm.modelFast, main: config.llm.modelMain },
    ...(options.onLogError ? { onLogError: options.onLogError } : {}),
  });
}
