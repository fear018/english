import {
  addWordsResponseSchema,
  reviewDueResponseSchema,
  reviewItemSchema,
  sessionReportSchema,
  spokenCheckResponseSchema,
} from '@engt/shared';
import { afterEach, describe, expect, it } from 'vitest';
import type { App } from '../../app.js';
import { hints, reviewItems, reviewLogs, sessions, utterances } from '../../db/schema/index.js';
import { MockLlmTransport } from '../../providers/llm/index.js';
import { MockSttProvider } from '../../providers/stt/index.js';
import { buildTestApp, mockLlm } from '../../test/app.js';
import { useTestDb } from '../../test/db.js';
import { unitFixture } from '../../test/fixtures.js';
import { syncCurriculum } from '../curriculum/sync.js';

const testDb = useTestDb();
let app: App | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

const analysisJson = JSON.stringify({
  errors: [
    {
      original: 'She go to work',
      corrected: 'She goes to work',
      explanation: 'Add -s.',
      category: 'third person -s',
    },
    {
      original: 'she go to work',
      corrected: 'She goes to work',
      explanation: 'Add -s.',
      category: 'third person -s',
    },
  ],
  rewrites: [],
  newVocab: [
    { word: 'commute', meaning: 'travel to work', example: 'I commute by bus.' },
    { word: 'rush hour', meaning: 'busy time', example: 'I avoid rush hour.' },
  ],
});

async function setup(transcription = 'She goes to work') {
  const { db } = testDb.client;
  await syncCurriculum(db, [unitFixture()]);
  app = await buildTestApp({
    db,
    llm: mockLlm(new MockLlmTransport().on('session_analysis', analysisJson)),
    stt: new MockSttProvider({ mode: 'timed', events: [], transcription }),
  });
  const [session] = await db
    .insert(sessions)
    .values({ mode: 'practice', unitId: 'daily-routine' })
    .returning();
  if (!session) throw new Error('no session');
  await db.insert(utterances).values({
    sessionId: session.id,
    speaker: 'user',
    turnIndex: 1,
    text: 'She go to work every day.',
    startMs: 0,
    endMs: 2000,
  });
  await db.insert(hints).values({
    sessionId: session.id,
    turnIndex: 1,
    level: 2,
    text: 'Every day she...',
    trigger: 'manual',
    status: 'used',
  });
  await app.inject({ method: 'POST', url: `/api/sessions/${session.id}/end` });
  await app.sessionService.drain();
  return { server: app, sessionId: session.id };
}

describe('review and report', () => {
  it('auto-adds correction cards without duplicates (T-41)', async () => {
    const { server } = await setup();
    const res = await server.inject({ method: 'GET', url: '/api/review/due' });
    const due = reviewDueResponseSchema.parse(res.json());
    expect(due.dueCount).toBe(1);
    expect(due.items[0]).toMatchObject({
      type: 'correction',
      front: 'She go to work',
      answer: 'She goes to work',
    });
  });

  it('adds selected words once (T-41)', async () => {
    const { server, sessionId } = await setup();
    const first = await server.inject({
      method: 'POST',
      url: '/api/review/words',
      payload: { sessionId, words: ['commute'] },
    });
    expect(addWordsResponseSchema.parse(first.json())).toEqual({ added: 1, skipped: 0 });
    const again = await server.inject({
      method: 'POST',
      url: '/api/review/words',
      payload: { sessionId, words: ['Commute', 'rush hour'] },
    });
    expect(addWordsResponseSchema.parse(again.json())).toEqual({ added: 1, skipped: 1 });
    const rows = await testDb.client.db.select().from(reviewItems);
    expect(
      rows
        .filter((r) => r.type === 'word')
        .map((r) => r.front)
        .sort(),
    ).toEqual(['commute', 'rush hour']);
  });

  it('grades a card, reschedules it and logs the answer (T-40)', async () => {
    const { server } = await setup();
    const due = reviewDueResponseSchema.parse(
      (await server.inject({ url: '/api/review/due' })).json(),
    );
    const id = due.items[0]?.id ?? '';
    const res = await server.inject({
      method: 'POST',
      url: `/api/review/${id}/grade`,
      payload: { grade: 'good' },
    });
    const item = reviewItemSchema.parse(res.json());
    expect(item).toMatchObject({ reps: 1, intervalDays: 1 });
    const after = reviewDueResponseSchema.parse(
      (await server.inject({ url: '/api/review/due' })).json(),
    );
    expect(after.dueCount).toBe(0);
    expect(await testDb.client.db.select().from(reviewLogs)).toHaveLength(1);
  });

  it('checks a spoken answer against the corrected sentence (T-42)', async () => {
    const { server } = await setup('she goes to work');
    const due = reviewDueResponseSchema.parse(
      (await server.inject({ url: '/api/review/due' })).json(),
    );
    const res = await server.inject({
      method: 'POST',
      url: `/api/review/${due.items[0]?.id ?? ''}/spoken`,
      headers: { 'content-type': 'audio/webm' },
      payload: Buffer.from([1, 2, 3]),
    });
    expect(spokenCheckResponseSchema.parse(res.json())).toEqual({
      transcript: 'she goes to work',
      similarity: 1,
      verdict: 'correct',
    });
  });

  it('returns the session report (T-39)', async () => {
    const { server, sessionId } = await setup();
    const res = await server.inject({ url: `/api/sessions/${sessionId}/report` });
    expect(res.statusCode).toBe(200);
    const report = sessionReportSchema.parse(res.json());
    expect(report.analysis?.status).toBe('done');
    expect(report.metrics?.words).toBe(6);
    expect(report.hints.byLevel['2'].used).toBe(1);
    expect(report.targets.vocab).toHaveLength(3);
    expect(report.recurringErrors[0]?.category).toBe('third person -s');
  });
});
