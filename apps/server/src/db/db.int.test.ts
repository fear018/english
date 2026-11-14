import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { useTestDb } from '../test/db.js';
import { pingDb } from './client.js';
import { settings } from './schema/index.js';

const testDb = useTestDb();

describe('database layer', () => {
  it('connects to the test database', async () => {
    expect(await pingDb(testDb.client.sql)).toBe(true);
  });

  it('writes and reads a row', async () => {
    const { db } = testDb.client;
    await db.insert(settings).values({ level: 'B2', practiceDays: [1, 3, 5] });

    const [row] = await db.select().from(settings).where(eq(settings.id, 1));
    expect(row).toMatchObject({
      id: 1,
      level: 'B2',
      practiceDays: [1, 3, 5],
      hintSilenceMs: 3000,
      maxL3Hints: 5,
      vlogDay: 5,
    });
  });

  it('starts each test with empty tables', async () => {
    const rows = await testDb.client.db.select().from(settings);
    expect(rows).toHaveLength(0);
  });

  it('enforces the single settings row', async () => {
    await expect(testDb.client.db.insert(settings).values({ id: 2 })).rejects.toThrow();
  });
});
