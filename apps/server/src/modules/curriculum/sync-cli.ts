import { fileURLToPath } from 'node:url';
import { ConfigError, loadConfig, loadEnvFile } from '../../config/index.js';
import { createDbClient } from '../../db/client.js';
import { CurriculumError, loadCurriculum } from './loader.js';
import { syncCurriculum } from './sync.js';
import { loadStories } from '../stories/loader.js';
import { syncStories } from '../stories/sync.js';

loadEnvFile([fileURLToPath(new URL('../../../../../.env', import.meta.url))]);

async function main(): Promise<void> {
  const config = loadConfig();
  const dir = process.argv[2];
  const files = await loadCurriculum(dir);
  const storyFiles = await loadStories(undefined, new Set(files.map((f) => f.id)));
  const client = createDbClient(config.databaseUrl, { max: 1 });
  try {
    const result = await syncCurriculum(client.db, files);
    console.log(
      `[curriculum] synced ${result.units} units, ${result.grammarTargets} grammar targets, ` +
        `${result.vocabTargets} vocab targets` +
        (result.softDeletedTargets ? `, soft-deleted ${result.softDeletedTargets} targets` : '') +
        (result.softDeletedUnits ? `, soft-deleted ${result.softDeletedUnits} units` : ''),
    );
    const storyResult = await syncStories(client.db, storyFiles);
    console.log(
      `[curriculum] synced ${storyResult.stories} stories` +
        (storyResult.softDeleted ? `, soft-deleted ${storyResult.softDeleted}` : ''),
    );
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  if (error instanceof ConfigError || error instanceof CurriculumError) {
    console.error(`[curriculum] ${error.message}`);
  } else {
    console.error('[curriculum] sync failed', error);
  }
  process.exit(1);
});
