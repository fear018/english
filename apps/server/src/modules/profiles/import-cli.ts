import { fileURLToPath } from 'node:url';
import { ConfigError, loadConfig, loadEnvFile } from '../../config/index.js';
import { createDbClient } from '../../db/client.js';
import { importProfiles } from './import.js';

loadEnvFile([fileURLToPath(new URL('../../../../../.env', import.meta.url))]);

async function main(): Promise<void> {
  const config = loadConfig();
  const client = createDbClient(config.databaseUrl, { max: 1 });
  try {
    const result = await importProfiles(client.db, process.argv[2]);
    const levels = Object.entries(result.wordsByLevel)
      .map(([level, n]) => `${level} ${n}`)
      .join(', ');
    console.log(
      `[profiles] ${result.words} words (${levels}; ${result.oxfordWords} from the Oxford 5000), ${result.grammarItems} grammar items`,
    );
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof ConfigError ? `[profiles] ${error.message}` : error);
  process.exit(1);
});
