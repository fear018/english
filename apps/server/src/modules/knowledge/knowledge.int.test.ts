import { knowledgeResponseSchema } from '@engt/shared';
import { afterEach, describe, expect, it } from 'vitest';
import type { App } from '../../app.js';
import { reviewItems, sessions, targetUsages, utterances } from '../../db/schema/index.js';
import { buildTestApp } from '../../test/app.js';
import { useTestDb } from '../../test/db.js';
import { unitFixture } from '../../test/fixtures.js';
import { syncCurriculum } from '../curriculum/sync.js';
import { importWordlist, parseWordlistCsv } from '../wordlist/wordlist.js';

const testDb = useTestDb();
let app: App | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function seed(withWordlist: boolean) {
  const { db } = testDb.client;
  await syncCurriculum(db, [unitFixture()]);
  const [session] = await db
    .insert(sessions)
    .values({ mode: 'practice', unitId: 'daily-routine', status: 'ended' })
    .returning();
  if (!session) throw new Error('no session');
  const [utt] = await db
    .insert(utterances)
    .values({
      sessionId: session.id,
      speaker: 'user',
      turnIndex: 1,
      text: 'I commute every day and the deadline is ubiquitous, zorbing too.',
    })
    .returning();
  if (!utt) throw new Error('no utterance');
  const base = { sessionId: session.id, utteranceId: utt.id };
  const grammar = {
    ...base,
    targetType: 'grammar' as const,
    targetId: 'daily-routine:present-simple',
  };
  await db.insert(targetUsages).values([
    ...Array.from({ length: 5 }, () => ({ ...grammar, correct: true, excerpt: 'I commute' })),
    { ...grammar, correct: false, excerpt: 'she commute' },
    {
      ...base,
      targetType: 'vocab',
      targetId: 'daily-routine:commute:verb',
      correct: true,
      excerpt: 'i commute every day',
    },
  ]);
  await db.insert(reviewItems).values({
    type: 'word',
    front: 'rush hour',
    back: 'busy time\nExample: x',
    dedupeKey: 'rush hour',
    reps: 3,
    intervalDays: 25,
  });
  if (withWordlist) {
    await importWordlist(
      db,
      parseWordlistCsv('commute,verb,B1\nday,noun,A1\ndeadline,noun,B2\nubiquitous,adjective,C2')
        .rows,
    );
  }
  app = await buildTestApp({ db });
  return app;
}

describe('GET /api/knowledge', () => {
  it('returns the grammar map, vocabulary and review words', async () => {
    const server = await seed(false);
    const body = knowledgeResponseSchema.parse(
      (await server.inject({ url: '/api/knowledge' })).json(),
    );
    expect(body.grammar).toHaveLength(1);
    expect(body.grammar[0]).toMatchObject({
      status: 'mastered',
      correct: 5,
      total: 6,
      required: 5,
      reference: 'Murphy 2',
    });
    expect(body.grammar[0]?.examples).toHaveLength(3);
    const commute = body.words.find((w) => w.lemma === 'commute');
    expect(commute).toMatchObject({ uses: 1, lastExcerpt: 'i commute every day', level: null });
    expect(body.words.find((w) => w.lemma === 'routine')?.uses).toBe(0);
    expect(body.cards).toEqual([
      expect.objectContaining({ word: 'rush hour', meaning: 'busy time', strength: 'known' }),
    ]);
    expect(body.cefr).toEqual({ available: false, sessions: [] });
  });

  it('computes the CEFR range per session when a word list is loaded', async () => {
    const server = await seed(true);
    const body = knowledgeResponseSchema.parse(
      (await server.inject({ url: '/api/knowledge' })).json(),
    );
    expect(body.cefr.available).toBe(true);
    expect(body.cefr.sessions).toHaveLength(1);
    expect(body.cefr.sessions[0]?.bands).toEqual({ 'A1-A2': 1, B1: 1, B2: 1, 'C1-C2': 1 });
    expect(body.cefr.sessions[0]?.unlisted).toBeGreaterThanOrEqual(1);
    expect(body.words.find((w) => w.lemma === 'commute')?.level).toBe('B1');
  });
});
