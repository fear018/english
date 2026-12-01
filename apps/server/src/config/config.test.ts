import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './index.js';

const base = { DATABASE_URL: 'postgres://engt:engt@localhost:5433/engt' };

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
  it('needs only the database: no API key, defaults for the rest', () => {
    const config = loadConfig(base);
    expect(config.server).toEqual({ host: '127.0.0.1', port: 3001, logLevel: 'info' });
    expect(config.webDir).toBeUndefined();
    expect(config.llm).toEqual({
      anthropicApiKey: undefined,
      modelFast: 'claude-haiku-5-5',
      modelMain: 'claude-sonnet-5-5',
    });
  });

  it('coerces numbers and reads the optional web directory', () => {
    const config = loadConfig({ ...base, PORT: '4000', WEB_DIR: '/app/web' });
    expect(config.server.port).toBe(4000);
    expect(config.webDir).toBe('/app/web');
  });

  it('fails when DATABASE_URL is missing or invalid', () => {
    expectConfigError({}, 'DATABASE_URL');
    expectConfigError({ DATABASE_URL: 'mysql://x' }, 'DATABASE_URL');
  });

  it('accepts CLAUDE_API_KEY as an alias for ANTHROPIC_API_KEY', () => {
    const config = loadConfig({ ...base, ANTHROPIC_API_KEY: '', CLAUDE_API_KEY: 'sk-alias' });
    expect(config.llm.anthropicApiKey).toBe('sk-alias');
  });
});
