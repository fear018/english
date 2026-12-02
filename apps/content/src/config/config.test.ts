import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './index.js';

describe('loadConfig', () => {
  it('needs nothing: no API key, default models', () => {
    expect(loadConfig({}).llm).toEqual({
      anthropicApiKey: undefined,
      modelFast: 'claude-haiku-5-5',
      modelMain: 'claude-sonnet-5-5',
    });
  });

  it('accepts CLAUDE_API_KEY as an alias for ANTHROPIC_API_KEY', () => {
    const config = loadConfig({ ANTHROPIC_API_KEY: '', CLAUDE_API_KEY: 'sk-alias' });
    expect(config.llm.anthropicApiKey).toBe('sk-alias');
  });

  it('rejects empty model names', () => {
    expect(() => loadConfig({ LLM_MODEL_MAIN: '' })).toThrow(ConfigError);
  });
});
