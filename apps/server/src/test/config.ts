import { loadConfig, type AppConfig } from '../config/index.js';

/** Config for tests: silent logs, a test database URL. */
export function testConfig(overrides: Record<string, string> = {}): AppConfig {
  return loadConfig({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: 'postgres://engt:engt@localhost:5433/engt_test',
    ...overrides,
  });
}
