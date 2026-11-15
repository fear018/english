import { errorResponseSchema, settingsResponseSchema } from '@engt/shared';
import { afterEach, describe, expect, it } from 'vitest';
import type { App } from '../../app.js';
import { DEFAULT_COHOST_STYLE } from '../../prompts/style.js';
import { buildTestApp } from '../../test/app.js';
import { useTestDb } from '../../test/db.js';

const testDb = useTestDb();
let app: App | undefined;

async function makeApp() {
  app = await buildTestApp({ db: testDb.client.db });
  return app;
}

afterEach(async () => {
  await app?.close();
  app = undefined;
});

const valid = {
  level: 'B2',
  cohostStyle: 'Calm, witty, a bit sarcastic.',
  hintSilenceMs: 4000,
  maxL3Hints: 3,
  practiceDays: [5, 1, 3],
  vlogDay: 6,
  correctionMode: 'show',
};

describe('settings API', () => {
  it('returns default settings and runtime config', async () => {
    const server = await makeApp();
    const res = await server.inject({ method: 'GET', url: '/api/settings' });
    expect(res.statusCode).toBe(200);
    const body = settingsResponseSchema.parse(res.json());
    expect(body.settings).toEqual({
      level: 'B1',
      cohostStyle: DEFAULT_COHOST_STYLE,
      hintSilenceMs: 3000,
      maxL3Hints: 5,
      practiceDays: [1, 2, 3, 4],
      vlogDay: 5,
      correctionMode: 'repeat',
    });
    expect(body.runtime).toMatchObject({ vadPrerollMs: 300, vadTailMs: 1500, mockProviders: true });
  });

  it('persists updates (sorted practice days)', async () => {
    const server = await makeApp();
    const put = await server.inject({ method: 'PUT', url: '/api/settings', payload: valid });
    expect(put.statusCode).toBe(200);
    const get = await server.inject({ method: 'GET', url: '/api/settings' });
    expect(settingsResponseSchema.parse(get.json()).settings).toEqual({
      ...valid,
      practiceDays: [1, 3, 5],
    });
  });

  it('recreates the row if it is missing', async () => {
    await testDb.client.sql`delete from settings`;
    const server = await makeApp();
    const res = await server.inject({ method: 'GET', url: '/api/settings' });
    expect(res.statusCode).toBe(200);
  });

  it.each([
    ['unknown level', { ...valid, level: 'C1' }],
    ['duplicate days', { ...valid, practiceDays: [1, 1] }],
    ['day out of range', { ...valid, vlogDay: 8 }],
    ['too short silence', { ...valid, hintSilenceMs: 100 }],
    ['empty style', { ...valid, cohostStyle: '  ' }],
  ])('rejects %s', async (_name, payload) => {
    const server = await makeApp();
    const res = await server.inject({ method: 'PUT', url: '/api/settings', payload });
    expect(res.statusCode).toBe(400);
    expect(errorResponseSchema.parse(res.json()).error.code).toBe('VALIDATION_ERROR');
  });
});
