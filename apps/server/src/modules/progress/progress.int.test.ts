import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import {
  sessionAnalyses,
  sessionMetrics,
  sessions,
  targetUsages,
  unitProgress,
  utterances,
} from '../../db/schema/index.js';
import { MockLlmTransport } from '../../providers/llm/index.js';
import { mockLlm } from '../../test/app.js';
import { testConfig } from '../../test/config.js';
import { useTestDb } from '../../test/db.js';
import { unitFixture } from '../../test/fixtures.js';
import { createPostSessionPipeline } from '../analysis/pipeline.js';
import { getAnalysis } from '../analysis/service.js';
import { syncCurriculum } from '../curriculum/sync.js';
import { getRecurringErrors } from '../targets/repository.js';
import { completionRules } from '../units/routes.js';
import { updateUnitProgress } from './service.js';

const testDb = useTestDb();
const config = testConfig();
const rules = completionRules(config);
const log = { warn: () => undefined, info: () => undefined } as never;

const analysisJson = JSON.stringify({
  errors: [
    {
      original: 'she go',
      corrected: 'she goes',
      explanation: 'Add -s.',
      category: 'third person -s',
    },
    {
      original: 'in monday',
      corrected: 'on Monday',
      explanation: 'Days use on.',
      category: 'Prepositions',
    },
  ],
  rewrites: [{ original: 'I like very much coffee', natural: 'I really like coffee' }],
  newVocab: [{ word: 'commute', meaning: 'travel to work', example: 'I commute by bus.' }],
});

async function endedPracticeSession(unitId = 'daily-routine', text = 'She go to work in monday.') {
  const { db } = testDb.client;
  const [session] = await db
    .insert(sessions)
    .values({ mode: 'practice', unitId, status: 'ended', endedAt: new Date() })
    .returning();
  if (!session) throw new Error('no session');
  const [utt] = await db
    .insert(utterances)
    .values({ sessionId: session.id, speaker: 'user', turnIndex: 1, text, startMs: 0, endMs: 3000 })
    .returning();
  if (!utt) throw new Error('no utterance');
  return { session, utt };
}

async function setupUnits() {
  await syncCurriculum(testDb.client.db, [unitFixture(), unitFixture({ id: 'past', order: 2 })]);
}

describe('post-session pipeline', () => {
  it('stores analysis, metrics and updates the learner profile (T-36..T-38)', async () => {
    await setupUnits();
    const { session } = await endedPracticeSession();
    const transport = new MockLlmTransport().on('session_analysis', analysisJson);
    await createPostSessionPipeline({ db: testDb.client.db, llm: mockLlm(transport), config, log })(
      session,
    );

    const analysis = await getAnalysis(testDb.client.db, session.id);
    expect(analysis).toMatchObject({ status: 'done', attempts: 1 });
    expect(analysis?.errors).toHaveLength(2);
    expect(transport.calls[0]?.tier).toBe('main');

    const [metrics] = await testDb.client.db
      .select()
      .from(sessionMetrics)
      .where(eq(sessionMetrics.sessionId, session.id));
    expect(metrics).toMatchObject({ words: 6, errorsPer100: 33.3, speakingMs: 3000 });

    const profile = await getRecurringErrors(testDb.client.db);
    expect(profile.map((p) => p.category).sort()).toEqual(['prepositions', 'third person -s']);
  });

  it('stores the IELTS-style criteria (snapped to half bands) and the overall band', async () => {
    await setupUnits();
    const { session } = await endedPracticeSession();
    await testDb.client.db.insert(utterances).values({
      sessionId: session.id,
      speaker: 'user',
      turnIndex: 3,
      text: 'So my weekday starts early and I take the bus to work.',
      startMs: 4000,
      endMs: 8000,
      phase: 'monologue',
    });
    const transport = new MockLlmTransport().on(
      'session_analysis',
      JSON.stringify({
        ...JSON.parse(analysisJson),
        criteria: {
          fluency: { band: 5.2, comment: 'Speaks at length with some pauses.' },
          lexical: { band: 5.5, comment: 'Good everyday chunks.' },
          grammar: { band: 5, comment: 'Simple sentences, some errors.' },
          tips: ['Add one small story in Part 2.'],
        },
      }),
    );
    await createPostSessionPipeline({ db: testDb.client.db, llm: mockLlm(transport), config, log })(
      session,
    );
    expect(transport.calls[0]?.system).toContain('IELTS Speaking band descriptors');
    const analysis = await getAnalysis(testDb.client.db, session.id);
    expect(analysis?.criteria).toMatchObject({
      fluency: { band: 5 },
      lexical: { band: 5.5 },
      grammar: { band: 5 },
    });
    const [metrics] = await testDb.client.db
      .select()
      .from(sessionMetrics)
      .where(eq(sessionMetrics.sessionId, session.id));
    expect(metrics).toMatchObject({ estimatedBand: 5, monologueWords: 12, monologueMs: 4000 });
  });

  it('retries once, then marks the analysis failed but still stores metrics', async () => {
    await setupUnits();
    const { session } = await endedPracticeSession();
    const transport = new MockLlmTransport().on('session_analysis', 'not json at all');
    await createPostSessionPipeline({ db: testDb.client.db, llm: mockLlm(transport), config, log })(
      session,
    );
    const analysis = await getAnalysis(testDb.client.db, session.id);
    expect(analysis).toMatchObject({ status: 'failed', attempts: 2 });
    // 2 attempts × (call + repair call)
    expect(transport.calls).toHaveLength(4);
    const rows = await testDb.client.db.select().from(sessionMetrics);
    expect(rows).toHaveLength(1);
  });

  it('skips the model when the learner said nothing', async () => {
    await setupUnits();
    const [session] = await testDb.client.db
      .insert(sessions)
      .values({ mode: 'practice', unitId: 'daily-routine', status: 'ended' })
      .returning();
    if (!session) throw new Error('no session');
    const transport = new MockLlmTransport();
    await createPostSessionPipeline({ db: testDb.client.db, llm: mockLlm(transport), config, log })(
      session,
    );
    expect(transport.calls).toHaveLength(0);
    expect((await getAnalysis(testDb.client.db, session.id))?.status).toBe('done');
  });
});

describe('updateUnitProgress (T-38)', () => {
  it('completes a unit with enough correct usages and unlocks the next one', async () => {
    await setupUnits();
    const { db } = testDb.client;
    for (let i = 0; i < 3; i++) {
      const { session, utt } = await endedPracticeSession();
      const base = { sessionId: session.id, utteranceId: utt.id, excerpt: 'x', correct: true };
      await db.insert(targetUsages).values([
        { ...base, targetType: 'grammar', targetId: 'daily-routine:present-simple' },
        { ...base, targetType: 'grammar', targetId: 'daily-routine:present-simple' },
        { ...base, targetType: 'vocab', targetId: 'daily-routine:commute:verb' },
        { ...base, targetType: 'vocab', targetId: 'daily-routine:get_up:phrasal_verb' },
        { ...base, targetType: 'vocab', targetId: 'daily-routine:routine:noun' },
      ]);
    }
    const result = await updateUnitProgress(db, rules, 'daily-routine');
    expect(result).toEqual({ completed: true, unlockedUnitId: 'past' });
    const rows = await db.select().from(unitProgress);
    expect(Object.fromEntries(rows.map((r) => [r.unitId, r.status]))).toEqual({
      'daily-routine': 'completed',
      past: 'active',
    });
    expect(rows.find((r) => r.unitId === 'daily-routine')?.practiceSessions).toBe(3);
    expect(rows.find((r) => r.unitId === 'daily-routine')?.completedAt).not.toBeNull();
  });

  it('does not complete with too few correct usages', async () => {
    await setupUnits();
    const { db } = testDb.client;
    for (let i = 0; i < 3; i++) await endedPracticeSession();
    expect(await updateUnitProgress(db, rules, 'daily-routine')).toEqual({
      completed: false,
      unlockedUnitId: null,
    });
    const [row] = await db.select().from(sessionAnalyses);
    expect(row).toBeUndefined();
  });
});
