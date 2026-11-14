import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app.js';
import { ConfigError, loadConfig, loadEnvFile } from './config/index.js';
import { createDbClient, pingDb } from './db/client.js';
import { createLlmClient, DbLlmCallLogger } from './providers/llm/index.js';
import { createSttProvider } from './providers/stt/index.js';

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const repoRootEnv = resolve(repoRoot, '.env');
loadEnvFile([repoRootEnv]);

async function main(): Promise<void> {
  let config;
  try {
    config = loadConfig();
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(`[server] ${error.message}`);
      process.exit(1);
    }
    throw error;
  }

  const dbClient = createDbClient(config.databaseUrl);
  const llm = createLlmClient(config, {
    logger: new DbLlmCallLogger(dbClient.db),
    onLogError: (error) => console.error('[llm] failed to log call', error),
  });
  const app = await buildApp(config, {
    db: dbClient.db,
    checkDb: () => pingDb(dbClient.sql),
    llm,
    stt: createSttProvider(config),
    // MEDIA_DIR is relative to the repository root.
    mediaDir: resolve(repoRoot, config.mediaDir),
  });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    app.log.info({ signal }, 'Shutting down');
    await app.close();
    await dbClient.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ host: config.server.host, port: config.server.port });
}

main().catch((error: unknown) => {
  console.error('[server] Failed to start', error);
  process.exit(1);
});
