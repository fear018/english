import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { TestProject } from 'vitest/node';
import { createDbClient } from '../db/client.js';
import { runMigrations } from '../db/migrate.js';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

let container: StartedPostgreSqlContainer | undefined;

/** Starts one Postgres container for the whole integration run and applies migrations once. */
export async function setup(project: TestProject): Promise<void> {
  container = await new PostgreSqlContainer('postgres:16-alpine')
    .withDatabase('engt_test')
    .withUsername('engt')
    .withPassword('engt')
    .start();

  const databaseUrl = container.getConnectionUri();
  const client = createDbClient(databaseUrl, { max: 1 });
  try {
    await runMigrations(client.db);
  } finally {
    await client.close();
  }

  project.provide('databaseUrl', databaseUrl);
}

export async function teardown(): Promise<void> {
  await container?.stop();
}
