import type { AppConfig } from '../../config/index.js';
import { DeepgramSttProvider } from './deepgram.js';
import { MockSttProvider } from './mock.js';
import type { SttProvider } from './types.js';

export * from './types.js';
export { DeepgramSttProvider } from './deepgram.js';
export {
  MockSttProvider,
  DEFAULT_MOCK_UTTERANCES,
  type MockSttOptions,
  type MockSttEvent,
} from './mock.js';

export function createSttProvider(config: AppConfig): SttProvider {
  if (config.providers.mock) return new MockSttProvider({ mode: 'audio' });
  const apiKey = config.providers.deepgramApiKey;
  if (!apiKey) {
    // loadConfig guarantees a key outside mock mode.
    throw new Error('DEEPGRAM_API_KEY is required when MOCK_PROVIDERS=false');
  }
  return new DeepgramSttProvider({ apiKey, model: config.providers.sttModel });
}
