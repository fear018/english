import { eq, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { grammarProfileItems, vocabLevels } from '../../db/schema/index.js';
import { useTestDb } from '../../test/db.js';
import { importWordlist } from '../wordlist/wordlist.js';
import { importProfiles } from './import.js';

const testDb = useTestDb();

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
});
