import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { useTestDb } from '../test/db.js';
import { pingDb } from './client.js';
import { TABLE_NAMES, units } from './schema/index.js';

const testDb = useTestDb();

describe('database layer', () => {
  it('connects to the test database', async () => {
    expect(await pingDb(testDb.client.sql)).toBe(true);
  });

  it('writes and reads a row', async () => {
    const { db } = testDb.client;
    await db.insert(units).values({ id: 'u1', order: 1, title: 'Daily routine', level: 'B1' });
    const [row] = await db.select().from(units).where(eq(units.id, 'u1'));
    expect(row).toMatchObject({ id: 'u1', title: 'Daily routine', deletedAt: null });
  });

  it('has exactly the tables of the schema', async () => {
    const rows = await testDb.client.sql<{ tablename: string }[]>`
      select tablename from pg_tables where schemaname = 'public'
    `;
    expect(rows.map((row) => row.tablename).sort()).toEqual([...TABLE_NAMES].sort());
  });
});
