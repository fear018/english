import { knowledgeResponseSchema } from '@engt/shared';
import { eq, sql } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import type { App } from '../../app.js';
import { grammarProfileItems, sessions, utterances, vocabLevels } from '../../db/schema/index.js';
import { MockLlmTransport } from '../../providers/llm/index.js';
import { buildTestApp, mockLlm } from '../../test/app.js';
import { useTestDb } from '../../test/db.js';
import { unitFixture } from '../../test/fixtures.js';
import { syncCurriculum } from '../curriculum/sync.js';
import { detectGrammarProfile } from './detection.js';
import { importWordlist } from '../wordlist/wordlist.js';
import { importProfiles } from './import.js';

const testDb = useTestDb();
let app: App | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function endedSession(text: string) {
  const { db } = testDb.client;
  const [session] = await db
    .insert(sessions)
    .values({ mode: 'practice', unitId: 'daily-routine', status: 'ended' })
    .returning();
  if (!session) throw new Error('no session');
  await db
    .insert(utterances)
    .values({ sessionId: session.id, speaker: 'user', turnIndex: 1, text });
  return session;
}

describe('CEFR profiles', () => {
  it('imports vocabulary A1–C2 and grammar items idempotently', async () => {
    const { db } = testDb.client;
    const first = await importProfiles(db);
    const second = await importProfiles(db);
    expect(second).toEqual(first);
    expect(first.grammarItems).toBe(262);
    expect(Object.values(first.wordsByLevel).every((n) => n > 500)).toBe(true);
    const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(grammarProfileItems);
    expect(row?.n).toBe(262);
  });

  it('prefers Oxford levels and keeps custom word lists on re-import', async () => {
    const { db } = testDb.client;
    await importWordlist(db, [{ word: 'zzcustom', pos: 'noun', level: 'B1' }]);
    const result = await importProfiles(db);
    expect(result.oxfordWords).toBeGreaterThan(4800);
    const abandon = await db.select().from(vocabLevels).where(eq(vocabLevels.word, 'abandon'));
    expect(abandon.map((r) => [r.source, r.level])).toEqual([['oxford', 'B2']]);
    const custom = await db.select().from(vocabLevels).where(eq(vocabLevels.word, 'zzcustom'));
    expect(custom).toHaveLength(1);
  });

  it('detects profile grammar after a session and reports levels on the knowledge page', async () => {
    const { db } = testDb.client;
    await syncCurriculum(db, [unitFixture()]);
    await importProfiles(db);
    const items = await db.select().from(grammarProfileItems);
    const b1 = items.find((i) => i.level === 'B1' && i.register === 'spoken');
    const formalB1 = items.find((i) => i.level === 'B1' && i.register === 'formal');
    const c2 = items.find((i) => i.level === 'C2');
    if (!b1 || !c2 || !formalB1) throw new Error('fixture items');

    const session = await endedSession(
      'I usually commute to work, but yesterday I was walking because the weather was beautiful.',
    );
    const transport = new MockLlmTransport().on(
      'grammar_profile_detection',
      JSON.stringify({
        usages: [
          { code: b1.code, correct: true, excerpt: 'I was walking' },
          { code: b1.code, correct: true, excerpt: 'duplicate' },
          { code: c2.code, correct: true, excerpt: 'outside the checked levels' },
          { code: 'NOPE', correct: true, excerpt: 'unknown' },
        ],
      }),
    );
    const stored = await detectGrammarProfile(db, mockLlm(transport), session.id, 'B1');
    expect(stored).toBe(1);
    // B1 learner: only A2–B2 items are sent to the model.
    const sent = transport.calls[0]?.system ?? '';
    expect(sent).toContain(b1.code);
    expect(sent).not.toContain(`${c2.code} |`);
    // Formal items are not checked.
    expect(sent).not.toContain(`${formalB1.code} |`);

    app = await buildTestApp({ db });
    const body = knowledgeResponseSchema.parse(
      (await app.inject({ url: '/api/knowledge' })).json(),
    );
    expect(body.profile.available).toBe(true);
    expect(body.profile.grammar).toHaveLength(262);
    expect(body.profile.grammar.filter((g) => g.register === 'formal')).toHaveLength(41);
    expect(body.profile.grammar.find((g) => g.code === b1.code)).toMatchObject({
      correct: 1,
      status: 'practising',
      lastExcerpt: 'I was walking',
    });
    const levels = body.profile.vocab.map((v) => v.level);
    expect(levels).toEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
    expect(body.profile.vocab.reduce((sum, v) => sum + v.used, 0)).toBeGreaterThan(3);
    expect(body.profile.vocab.every((v) => v.listSize > 500)).toBe(true);
    expect(body.cefr.available).toBe(true);
    // Oxford 5000: levels A1–C1, at least the words said above are counted.
    expect(body.profile.oxford?.total).toBeGreaterThan(4800);
    expect(body.profile.oxford?.levels.map((l) => l.level)).toEqual(['A1', 'A2', 'B1', 'B2', 'C1']);
    expect(body.profile.oxford?.used).toBeGreaterThan(0);
  });
});
