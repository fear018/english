import { progressResponseSchema, todayResponseSchema } from '@engt/shared';
import { afterEach, describe, expect, it } from 'vitest';
import type { App } from '../../app.js';
import { sessionMetrics, sessions } from '../../db/schema/index.js';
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

const metrics = {
  speakingMs: 60000,
  words: 100,
  uniqueLemmas: 50,
  errorsPer100: 5,
  l3Share: 0.2,
  targetAccuracy: 0.8,
};

async function seed() {
  const { db } = testDb.client;
  await syncCurriculum(db, [unitFixture()]);
  const rows = [
    { mode: 'practice' as const, daysAgo: 2, wpm: 80 },
    { mode: 'vlog_record' as const, daysAgo: 1, wpm: 90 },
    { mode: 'practice' as const, daysAgo: 0, wpm: 95 },
    { mode: 'vlog_record' as const, daysAgo: 0, wpm: 110 },
  ];
  for (const row of rows) {
    const startedAt = new Date(Date.now() - row.daysAgo * 86_400_000);
    const [session] = await db
      .insert(sessions)
      .values({
        mode: row.mode,
        unitId: 'daily-routine',
        status: 'ended',
        startedAt,
        endedAt: startedAt,
      })
      .returning();
    if (!session) throw new Error('no session');
    await db.insert(sessionMetrics).values({ sessionId: session.id, ...metrics, wpm: row.wpm });
  }
  app = await buildTestApp({ db });
  return app;
}

describe('progress and today', () => {
  it('returns metrics over time and the first vs latest vlog (T-50)', async () => {
    const server = await seed();
    const body = progressResponseSchema.parse(
      (await server.inject({ url: '/api/progress' })).json(),
    );
    expect(body.points.map((p) => p.metrics.wpm)).toEqual([80, 90, 95, 110]);
    expect(body.vlogComparison?.first.metrics.wpm).toBe(90);
    expect(body.vlogComparison?.latest.metrics.wpm).toBe(110);
  });

  it('returns the current unit, plan, reviews and streak (T-51)', async () => {
    const server = await seed();
    const body = todayResponseSchema.parse((await server.inject({ url: '/api/today' })).json());
    expect(body.unit?.id).toBe('daily-routine');
    expect(['practice', 'vlog', 'rest']).toContain(body.plan);
    expect(body.practicedToday).toBe(true);
    expect(body.streakDays).toBe(3);
    expect(body.dueReviews).toBe(0);
  });
});
