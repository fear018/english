import { errorResponseSchema, unitDetailSchema, unitListResponseSchema } from '@engt/shared';
import { afterEach, describe, expect, it } from 'vitest';
import type { App } from '../../app.js';
import { sessions, targetUsages, utterances } from '../../db/schema/index.js';
import { buildTestApp } from '../../test/app.js';
import { useTestDb } from '../../test/db.js';
import { unitFixture } from '../../test/fixtures.js';
import { syncCurriculum } from '../curriculum/sync.js';

const testDb = useTestDb();
let app: App | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function setup() {
  const { db } = testDb.client;
  await syncCurriculum(db, [unitFixture(), unitFixture({ id: 'past', order: 2, title: 'Past' })]);
  app = await buildTestApp({ db });
  return app;
}

describe('units API', () => {
  it('lists units with status and empty progress', async () => {
    const server = await setup();
    const res = await server.inject({ method: 'GET', url: '/api/units' });
    expect(res.statusCode).toBe(200);
    const { units } = unitListResponseSchema.parse(res.json());
    expect(units.map((u) => [u.id, u.status])).toEqual([
      ['daily-routine', 'active'],
      ['past', 'locked'],
    ]);
    expect(units[0]?.progress).toEqual({
      practiceSessions: 0,
      grammarCorrect: {},
      vocabUsed: [],
      vocabCoverage: 0,
      completedAt: null,
    });
    expect(units[0]?.requirements).toEqual({
      grammarCorrectMin: 5,
      vocabCoverageMin: 0.7,
      practiceSessionsMin: 3,
    });
  });

  it('counts ended practice sessions, correct grammar and used vocab', async () => {
    const server = await setup();
    const { db } = testDb.client;
    const [session] = await db
      .insert(sessions)
      .values({ mode: 'practice', unitId: 'daily-routine', status: 'ended' })
      .returning();
    await db.insert(sessions).values({ mode: 'practice', unitId: 'daily-routine' }); // active
    if (!session) throw new Error('no session');
    const [utt] = await db
      .insert(utterances)
      .values({ sessionId: session.id, speaker: 'user', turnIndex: 1, text: 'I commute' })
      .returning();
    if (!utt) throw new Error('no utterance');
    const usage = { sessionId: session.id, utteranceId: utt.id, excerpt: 'x' };
    await db.insert(targetUsages).values([
      { ...usage, targetType: 'grammar', targetId: 'daily-routine:present-simple', correct: true },
      { ...usage, targetType: 'grammar', targetId: 'daily-routine:present-simple', correct: true },
      { ...usage, targetType: 'grammar', targetId: 'daily-routine:present-simple', correct: false },
      { ...usage, targetType: 'vocab', targetId: 'daily-routine:commute:verb', correct: true },
      { ...usage, targetType: 'vocab', targetId: 'daily-routine:commute:verb', correct: true },
    ]);

    const res = await server.inject({ method: 'GET', url: '/api/units' });
    const unit = unitListResponseSchema.parse(res.json()).units[0];
    expect(unit?.progress.practiceSessions).toBe(1);
    expect(unit?.progress.grammarCorrect).toEqual({ 'daily-routine:present-simple': 2 });
    expect(unit?.progress.vocabUsed).toEqual(['daily-routine:commute:verb']);
    expect(unit?.progress.vocabCoverage).toBeCloseTo(1 / 3);
  });

  it('returns a unit with targets', async () => {
    const server = await setup();
    const res = await server.inject({ method: 'GET', url: '/api/units/daily-routine' });
    expect(res.statusCode).toBe(200);
    const unit = unitDetailSchema.parse(res.json());
    expect(unit.grammar.map((g) => g.key)).toEqual(['present-simple']);
    expect(unit.vocab).toHaveLength(3);
    expect(unit.warmupPrompts.length).toBeGreaterThan(0);
  });

  it('returns 404 for unknown units', async () => {
    const server = await setup();
    const res = await server.inject({ method: 'GET', url: '/api/units/nope' });
    expect(res.statusCode).toBe(404);
    expect(errorResponseSchema.parse(res.json()).error.code).toBe('NOT_FOUND');
  });
});
