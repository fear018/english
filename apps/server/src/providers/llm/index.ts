import type { AppConfig } from '../../config/index.js';
import { AnthropicTransport } from './anthropic.js';
import { MockLlmTransport, type MockResponder } from './mock.js';
import { LlmService } from './service.js';
import type { LlmCallLogger, LlmTransport } from './types.js';

export * from './types.js';
export { LlmService } from './service.js';
export { MockLlmTransport } from './mock.js';
export { DbLlmCallLogger, MemoryLlmCallLogger } from './logger.js';

export interface CreateLlmOptions {
  logger: LlmCallLogger;
  /** Default responder for mock mode, used when no purpose handler matches. */
  mockResponder?: MockResponder;
  onLogError?: (error: unknown) => void;
}

export function createLlmTransport(config: AppConfig, mockResponder?: MockResponder): LlmTransport {
  if (config.providers.mock) {
    return new MockLlmTransport(mockResponder);
  }
  const apiKey = config.providers.anthropicApiKey;
  if (!apiKey) {
    // loadConfig guarantees a key outside mock mode.
    throw new Error('ANTHROPIC_API_KEY is required when MOCK_PROVIDERS=false');
  }
  return new AnthropicTransport({ apiKey });
}

export function createLlmClient(config: AppConfig, options: CreateLlmOptions): LlmService {
  return new LlmService({
    transport: createLlmTransport(config, options.mockResponder),
    logger: options.logger,
    models: { fast: config.providers.llmModelFast, main: config.providers.llmModelMain },
    ...(options.onLogError ? { onLogError: options.onLogError } : {}),
  });
}
