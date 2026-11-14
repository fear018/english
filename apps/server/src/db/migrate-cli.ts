import { fileURLToPath } from 'node:url';
import { ConfigError, loadConfig, loadEnvFile } from '../config/index.js';
import { createDbClient } from './client.js';
import { runMigrations } from './migrate.js';

loadEnvFile([fileURLToPath(new URL('../../../../.env', import.meta.url))]);

async function main(): Promise<void> {
  const config = loadConfig();
  const client = createDbClient(config.databaseUrl, { max: 1 });
  try {
    await runMigrations(client.db);
    console.log('[db] migrations applied');
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  if (error instanceof ConfigError) {
    console.error(`[db] ${error.message}`);
  } else {
    console.error('[db] migration failed', error);
  }
  process.exit(1);
});
