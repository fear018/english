import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConfigError, loadConfig, loadEnvFile } from '../../config/index.js';
import { createDbClient } from '../../db/client.js';
import { importWordlist, parseWordlistCsv } from './wordlist.js';

loadEnvFile([fileURLToPath(new URL('../../../../../.env', import.meta.url))]);

async function main(): Promise<void> {
  const path = process.argv[2];
  if (!path) {
    console.error('Usage: pnpm wordlist:import <file.csv>   (columns: word,pos,level)');
    process.exit(1);
  }
  // pnpm runs scripts in the package dir; resolve relative paths against the caller's cwd.
  const file = resolve(process.env.INIT_CWD ?? process.cwd(), path);
  const { rows, errors } = parseWordlistCsv(await readFile(file, 'utf8'));
  if (errors.length > 0) {
    console.error(`[wordlist] ${errors.length} invalid lines:\n${errors.slice(0, 20).join('\n')}`);
    process.exit(1);
  }
  const config = loadConfig();
  const client = createDbClient(config.databaseUrl, { max: 1 });
  try {
    const count = await importWordlist(client.db, rows);
    console.log(`[wordlist] imported ${count} words from ${file}`);
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof ConfigError ? `[wordlist] ${error.message}` : error);
  process.exit(1);
});
