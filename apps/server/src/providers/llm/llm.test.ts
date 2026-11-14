import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { buildParams } from './anthropic.js';
import { extractJson } from './json.js';
import { MemoryLlmCallLogger } from './logger.js';
import { MockLlmTransport } from './mock.js';
import { LlmService } from './service.js';
import { LlmJsonError, type LlmCallLogger, type LlmRequest } from './types.js';

const models = { fast: 'claude-haiku-5-5', main: 'claude-sonnet-5-5' };

function setup(transport = new MockLlmTransport()) {
  const logger = new MemoryLlmCallLogger();
  let t = 0;
  const service = new LlmService({ transport, logger, models, now: () => (t += 10) });
  return { service, transport, logger };
}

const request: LlmRequest = {
  purpose: 'test',
  tier: 'fast',
  system: 'You are a test.',
  messages: [{ role: 'user', content: 'Hello' }],
};

const hintSchema = z.object({ level: z.number().int().min(1).max(3), text: z.string().min(1) });

describe('extractJson', () => {
  it('parses plain, fenced and embedded JSON', () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
    expect(extractJson('```json\n{"a":2}\n```')).toEqual({ a: 2 });
    expect(extractJson('Sure! Here it is: {"a":3} Hope it helps.')).toEqual({ a: 3 });
    expect(extractJson('[1,2]')).toEqual([1, 2]);
  });

  it('throws when there is no JSON', () => {
    expect(() => extractJson('no json here')).toThrow();
  });
});

describe('LlmService', () => {
  it('resolves the model from the tier and logs the call', async () => {
    const { service, transport, logger } = setup(new MockLlmTransport().enqueue('Hi there!'));
    const text = await service.complete({ ...request, tier: 'main', sessionId: 's1' });
    expect(text).toBe('Hi there!');
    expect(transport.calls[0]?.model).toBe('claude-sonnet-5-5');
    expect(logger.entries).toEqual([
      expect.objectContaining({
        purpose: 'test',
        model: 'claude-sonnet-5-5',
        success: true,
        latencyMs: 10,
        sessionId: 's1',
      }),
    ]);
    expect(logger.entries[0]?.outputTokens).toBeGreaterThan(0);
  });

  it('streams deltas that join to the full text and logs once', async () => {
    const { service, logger } = setup(new MockLlmTransport().enqueue('One two three.'));
    const deltas: string[] = [];
    for await (const delta of service.stream(request)) deltas.push(delta);
    expect(deltas.length).toBeGreaterThan(1);
    expect(deltas.join('')).toBe('One two three.');
    expect(logger.entries).toHaveLength(1);
  });

  it('returns validated JSON', async () => {
    const { service } = setup(new MockLlmTransport().enqueue('{"level":2,"text":"I usually..."}'));
    await expect(service.completeJson(request, hintSchema)).resolves.toEqual({
      level: 2,
      text: 'I usually...',
    });
  });

  it('adds the JSON schema to the system prompt', async () => {
    const { service, transport } = setup(new MockLlmTransport().enqueue('{"level":1,"text":"x"}'));
    await service.completeJson(request, hintSchema);
    expect(transport.calls[0]?.system).toContain('JSON Schema');
    expect(transport.calls[0]?.system).toContain('"level"');
  });

  it('repairs invalid JSON once', async () => {
    const transport = new MockLlmTransport().enqueue(
      '{"level":7,"text":"bad"}',
      '{"level":3,"text":"I have just finished my report."}',
    );
    const { service, logger } = setup(transport);
    const result = await service.completeJson(request, hintSchema);
    expect(result.level).toBe(3);
    expect(transport.calls).toHaveLength(2);
    const repairMessages = transport.calls[1]?.messages ?? [];
    expect(repairMessages.at(-2)).toEqual({
      role: 'assistant',
      content: '{"level":7,"text":"bad"}',
    });
    expect(repairMessages.at(-1)?.content).toContain('not valid');
    expect(logger.entries.map((e) => e.purpose)).toEqual(['test', 'test:repair']);
  });

  it('throws LlmJsonError when the repair also fails', async () => {
    const { service } = setup(new MockLlmTransport().enqueue('nope', 'still nope'));
    await expect(service.completeJson(request, hintSchema)).rejects.toBeInstanceOf(LlmJsonError);
  });

  it('logs failed calls and rethrows', async () => {
    const transport = new MockLlmTransport();
    transport.complete = () => Promise.reject(new Error('boom'));
    const { service, logger } = setup(transport);
    await expect(service.complete(request)).rejects.toThrow('boom');
    expect(logger.entries[0]).toMatchObject({ success: false, errorMessage: 'boom' });
  });

  it('does not fail the call when logging fails', async () => {
    const failingLogger: LlmCallLogger = { log: () => Promise.reject(new Error('db down')) };
    const errors: unknown[] = [];
    const service = new LlmService({
      transport: new MockLlmTransport().enqueue('fine'),
      logger: failingLogger,
      models,
      onLogError: (error) => errors.push(error),
    });
    await expect(service.complete(request)).resolves.toBe('fine');
    expect(errors).toHaveLength(1);
  });
});

describe('MockLlmTransport', () => {
  it('uses purpose handlers, including for repair calls, then the fallback', async () => {
    const transport = new MockLlmTransport(() => 'fallback')
      .on('partner_reply', 'Nice! What do you usually do?')
      .on('hint', (req) => `hint for ${req.tier}`);
    const { service } = setup(transport);
    expect(await service.complete({ ...request, purpose: 'partner_reply' })).toContain('usually');
    expect(await service.complete({ ...request, purpose: 'hint:repair' })).toBe('hint for fast');
    expect(await service.complete({ ...request, purpose: 'other' })).toBe('fallback');
  });
});

describe('buildParams', () => {
  const base = { ...request, model: 'claude-haiku-5-5', maxTokens: 500 };

  it('uses low effort and no thinking for the fast Haiku tier', () => {
    const params = buildParams(base);
    expect(params).toMatchObject({
      model: 'claude-haiku-5-5',
      max_tokens: 500,
      output_config: { effort: 'low' },
      thinking: { type: 'disabled' },
    });
    expect(params.fallbacks).toBeUndefined();
    expect(params).not.toHaveProperty('temperature');
  });

  it('uses high effort and refusal fallbacks for Sonnet 5.5 analysis', () => {
    const params = buildParams({ ...base, tier: 'main', model: 'claude-sonnet-5-5' });
    expect(params).toMatchObject({
      output_config: { effort: 'high' },
      fallbacks: 'default',
      betas: ['server-side-fallback-2026-07-01'],
    });
    expect(params.thinking).toBeUndefined();
  });
});
