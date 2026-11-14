import { loadConfig, type AppConfig } from '../config/index.js';

/** Config for unit tests: mock providers, silent logs, default thresholds. */
export function testConfig(overrides: Record<string, string> = {}): AppConfig {
  return loadConfig({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    MOCK_PROVIDERS: 'true',
    DATABASE_URL: 'postgres://engt:engt@localhost:5433/engt_test',
    ...overrides,
  });
}
