import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { useTestDb } from '../../test/db.js';
import { findWordsAboveLevel, hasWordlist, importWordlist, parseWordlistCsv } from './wordlist.js';

const testDb = useTestDb();
const sample = readFileSync(new URL('./fixtures/sample.csv', import.meta.url), 'utf8');

describe('wordlist', () => {
  it('returns nothing when no list is loaded', async () => {
    expect(await hasWordlist(testDb.client.db)).toBe(false);
    expect(await findWordsAboveLevel(testDb.client.db, 'A ubiquitous problem', 'B1')).toEqual([]);
  });

  it('imports and finds words above a level using lemmas', async () => {
    const { db } = testDb.client;
    await importWordlist(db, parseWordlistCsv(sample).rows);
    expect(await hasWordlist(db)).toBe(true);

    const found = await findWordsAboveLevel(
      db,
      'I often procrastinated before deadlines, it is ubiquitous at work.',
      'B2',
    );
    expect(found.map((f) => [f.lemma, f.level])).toEqual([
      ['procrastinate', 'C1'],
      ['ubiquitous', 'C2'],
    ]);
  });

  it('re-import updates levels', async () => {
    const { db } = testDb.client;
    await importWordlist(db, parseWordlistCsv(sample).rows);
    await importWordlist(db, parseWordlistCsv('deadline,noun,C1').rows);
    const found = await findWordsAboveLevel(db, 'deadline', 'B2');
    expect(found).toHaveLength(1);
  });
});
