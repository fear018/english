import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp, type App, type AppDeps } from '../app.js';
import type { Db } from '../db/client.js';
import { LlmService, MemoryLlmCallLogger, MockLlmTransport } from '../providers/llm/index.js';
import { MockSttProvider } from '../providers/stt/index.js';
import { testConfig } from './config.js';

export function mockLlm(transport = new MockLlmTransport()) {
  return new LlmService({
    transport,
    logger: new MemoryLlmCallLogger(),
    models: { fast: 'mock-fast', main: 'mock-main' },
  });
}

/**
 * Builds an app for tests. Unit tests that never touch the database may omit `db`:
 * a proxy that throws on any use is passed instead, so accidental DB access fails loudly.
 */
export async function buildTestApp(
  deps: Partial<AppDeps> = {},
  configOverrides: Record<string, string> = {},
): Promise<App> {
  const noDb = new Proxy(
    {},
    {
      get() {
        throw new Error('This test did not provide a database');
      },
    },
  ) as Db; // Proxy stands in for Db only in DB-free unit tests; any access throws.
  return buildApp(testConfig(configOverrides), {
    db: deps.db ?? noDb,
    checkDb: deps.checkDb ?? (() => Promise.resolve(true)),
    llm: deps.llm ?? mockLlm(),
    stt: deps.stt ?? new MockSttProvider({ mode: 'timed', events: [] }),
    mediaDir: deps.mediaDir ?? join(tmpdir(), 'engt-test-media'),
    ...(deps.createController ? { createController: deps.createController } : {}),
  });
}
