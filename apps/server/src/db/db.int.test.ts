import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { useTestDb } from '../test/db.js';
import { pingDb } from './client.js';
import { TABLE_NAMES, learnerProfile, settings, units } from './schema/index.js';

const testDb = useTestDb();

describe('database layer', () => {
  it('connects to the test database', async () => {
    expect(await pingDb(testDb.client.sql)).toBe(true);
  });

  it('writes and reads a row', async () => {
    const { db } = testDb.client;
    await db.insert(units).values({
      id: 'u1',
      order: 1,
      title: 'Daily routine',
      level: 'B1',
      vlogTheme: 'My typical day',
      conversationTopics: ['mornings'],
      warmupPrompts: ['What time do you get up?'],
    });
    const [row] = await db.select().from(units).where(eq(units.id, 'u1'));
    expect(row).toMatchObject({
      id: 'u1',
      title: 'Daily routine',
      conversationTopics: ['mornings'],
    });
  });
});

describe('schema v1', () => {
  it('has every table from section 7', async () => {
    const rows = await testDb.client.sql<{ tablename: string }[]>`
      select tablename from pg_tables where schemaname = 'public'
    `;
    const existing = rows.map((row) => row.tablename).sort();
    expect(existing).toEqual([...TABLE_NAMES].sort());
  });

  it('seeds one settings row with defaults', async () => {
    const rows = await testDb.client.db.select().from(settings);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: 1,
      level: 'B1',
      hintSilenceMs: 3000,
      maxL3Hints: 5,
      practiceDays: [1, 2, 3, 4],
      vlogDay: 5,
    });
  });

  it('seeds the learner profile row', async () => {
    const rows = await testDb.client.db.select().from(learnerProfile);
    expect(rows).toEqual([expect.objectContaining({ id: 1, recurringErrors: [] })]);
  });

  it('enforces the single settings row', async () => {
    await expect(testDb.client.db.insert(settings).values({ id: 2 })).rejects.toThrow();
  });

  it('has indexes on session_id, due_at and unit_id', async () => {
    const rows = await testDb.client.sql<{ indexname: string }[]>`
      select indexname from pg_indexes where schemaname = 'public'
    `;
    const names = rows.map((row) => row.indexname);
    expect(names).toEqual(
      expect.arrayContaining([
        'utterances_session_id_idx',
        'hints_session_id_idx',
        'target_usages_session_id_idx',
        'review_items_due_at_idx',
        'grammar_targets_unit_id_idx',
        'vocab_targets_unit_id_idx',
        'sessions_unit_id_idx',
      ]),
    );
  });
});
