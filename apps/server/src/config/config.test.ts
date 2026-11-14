import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './index.js';

const base = {
  DATABASE_URL: 'postgres://engt:engt@localhost:5433/engt',
  ANTHROPIC_API_KEY: 'sk-ant-test',
  DEEPGRAM_API_KEY: 'dg-test',
};

function expectConfigError(env: Record<string, string | undefined>, fragment: string) {
  try {
    loadConfig(env);
    expect.fail('expected ConfigError');
  } catch (error) {
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as ConfigError).message).toContain(fragment);
  }
}

describe('loadConfig', () => {
  it('parses a valid config and applies section 8 defaults', () => {
    const config = loadConfig(base);
    expect(config.providers.mock).toBe(false);
    expect(config.providers.llmModelFast).toBe('claude-haiku-5-5');
    expect(config.providers.llmModelMain).toBe('claude-sonnet-5-5');
    expect(config.server.port).toBe(3001);
    expect(config.thresholds).toMatchObject({
      turnEndSilenceMs: 1200,
      vadPrerollMs: 300,
      vadTailMs: 1500,
      hintSilenceMs: 3000,
      maxL3Hints: 5,
      hintRejectSimilarity: 0.7,
      hintL3UsedSimilarity: 0.6,
      hintL3PartialSimilarity: 0.3,
      unitGrammarCorrectMin: 5,
      unitVocabCoverageMin: 0.7,
      unitPracticeSessionsMin: 3,
      vlogPauseMs: 2500,
      vlogOverlayMaxWords: 8,
    });
  });

  it('coerces numeric overrides from strings', () => {
    const config = loadConfig({ ...base, HINT_SILENCE_MS: '4500', PORT: '4000' });
    expect(config.thresholds.hintSilenceMs).toBe(4500);
    expect(config.server.port).toBe(4000);
  });

  it('fails when DATABASE_URL is missing', () => {
    expectConfigError({ ...base, DATABASE_URL: undefined }, 'DATABASE_URL');
  });

  it('fails when an API key is missing outside mock mode', () => {
    expectConfigError({ ...base, DEEPGRAM_API_KEY: '' }, 'DEEPGRAM_API_KEY');
    expectConfigError({ ...base, ANTHROPIC_API_KEY: undefined }, 'ANTHROPIC_API_KEY');
  });

  it('allows missing API keys in mock mode', () => {
    const config = loadConfig({ DATABASE_URL: base.DATABASE_URL, MOCK_PROVIDERS: 'true' });
    expect(config.providers.mock).toBe(true);
    expect(config.providers.anthropicApiKey).toBeUndefined();
    expect(config.providers.deepgramApiKey).toBeUndefined();
  });

  it('accepts CLAUDE_API_KEY as an alias for ANTHROPIC_API_KEY', () => {
    const config = loadConfig({ ...base, ANTHROPIC_API_KEY: '', CLAUDE_API_KEY: 'sk-alias' });
    expect(config.providers.anthropicApiKey).toBe('sk-alias');
  });

  it('rejects VAD tail not greater than turn end silence (R-07)', () => {
    expectConfigError({ ...base, VAD_TAIL_MS: '1200' }, 'VAD_TAIL_MS');
  });

  it('rejects invalid values with a readable message', () => {
    expectConfigError({ ...base, MAX_L3_HINTS: 'many' }, 'MAX_L3_HINTS');
    expectConfigError({ ...base, UNIT_VOCAB_COVERAGE_MIN: '1.5' }, 'UNIT_VOCAB_COVERAGE_MIN');
  });
});
