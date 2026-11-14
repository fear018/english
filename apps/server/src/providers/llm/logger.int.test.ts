import { describe, expect, it } from 'vitest';
import { llmCalls } from '../../db/schema/index.js';
import { useTestDb } from '../../test/db.js';
import { DbLlmCallLogger } from './logger.js';
import { MockLlmTransport } from './mock.js';
import { LlmService } from './service.js';

const testDb = useTestDb();

describe('DbLlmCallLogger', () => {
  it('writes one llm_calls row per call', async () => {
    const service = new LlmService({
      transport: new MockLlmTransport().enqueue('Hello!'),
      logger: new DbLlmCallLogger(testDb.client.db),
      models: { fast: 'claude-haiku-5-5', main: 'claude-sonnet-5-5' },
    });
    await service.complete({
      purpose: 'partner_reply',
      tier: 'fast',
      system: 's',
      messages: [{ role: 'user', content: 'Hi' }],
    });
    const rows = await testDb.client.db.select().from(llmCalls);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      purpose: 'partner_reply',
      model: 'claude-haiku-5-5',
      success: true,
    });
    expect(rows[0]?.latencyMs).toBeGreaterThanOrEqual(0);
  });
});
