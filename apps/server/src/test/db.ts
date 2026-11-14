import { afterAll, beforeAll, beforeEach, inject } from 'vitest';
import { createDbClient, type DbClient } from '../db/client.js';

/**
 * Truncates every table in the public schema, then restores the singleton rows that the seed
 * migration creates, so each test starts from a freshly migrated state.
 * Migration bookkeeping lives in the `drizzle` schema and is not touched.
 */
export async function truncateAll(sql: DbClient['sql']): Promise<void> {
  const rows = await sql<{ tablename: string }[]>`
    select tablename from pg_tables where schemaname = 'public'
  `;
  if (rows.length === 0) return;
  const tables = rows.map((row) => `"public"."${row.tablename}"`).join(', ');
  await sql.unsafe(`truncate table ${tables} restart identity cascade`);
  await sql`insert into settings (id) values (1) on conflict (id) do nothing`;
  await sql`insert into learner_profile (id) values (1) on conflict (id) do nothing`;
}

/**
 * Use inside an integration test file (`*.int.test.ts`). Connects to the shared test container,
 * truncates all tables before each test and closes the pool after the file.
 */
export function useTestDb(): { readonly client: DbClient } {
  let client: DbClient | undefined;

  beforeAll(() => {
    client = createDbClient(inject('databaseUrl'), { max: 2 });
  });

  beforeEach(async () => {
    await truncateAll(getClient().sql);
  });

  afterAll(async () => {
    await client?.close();
  });

  function getClient(): DbClient {
    if (!client) {
      throw new Error('useTestDb(): client is only available inside tests');
    }
    return client;
  }

  return {
    get client() {
      return getClient();
    },
  };
}
