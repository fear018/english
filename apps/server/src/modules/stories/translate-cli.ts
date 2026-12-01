import { fileURLToPath } from 'node:url';
import type { StoryFile } from '@engt/shared';
import { ConfigError, loadConfig, loadEnvFile } from '../../config/index.js';
import { createDbClient } from '../../db/client.js';
import { createLlmClient, DbLlmCallLogger } from '../../providers/llm/index.js';
import { loadStories, loadStoryTranslations } from './loader.js';
import { translateStory, translationStats, writeTranslation } from './translator.js';

loadEnvFile([fileURLToPath(new URL('../../../../../.env', import.meta.url))]);

function parseArgs(argv: string[]): { force: boolean; limit: number; concurrency: number } {
  let force = false;
  let limit = Number.POSITIVE_INFINITY;
  let concurrency = 4;
  for (let i = 0; i < argv.length; i++) {
    const value = Number.parseInt(argv[i + 1] ?? '', 10);
    if (argv[i] === '--force') force = true;
    else if (argv[i] === '--limit' && value > 0) {
      limit = value;
      i++;
    } else if (argv[i] === '--concurrency' && value > 0) {
      concurrency = Math.min(8, value);
      i++;
    }
  }
  return { force, limit, concurrency };
}

/**
 * Precomputes reader translations (sentences and in-context words) for stories that have none
 * or whose text changed. Usage: pnpm stories:translate [-- --force] [--limit N] [--concurrency N]
 * Then run pnpm curriculum:sync to load them.
 */
async function main(): Promise<void> {
  const { force, limit, concurrency } = parseArgs(process.argv.slice(2));
  const config = loadConfig();
  if (config.providers.mock)
    throw new Error('Translation needs real providers (MOCK_PROVIDERS=false)');
  const stories = await loadStories();
  const existing = await loadStoryTranslations(stories);
  const todo = stories.filter((s) => force || !existing.byId.has(s.id)).slice(0, limit);
  console.log(`[translate] ${todo.length} of ${stories.length} stories to translate`);

  const client = createDbClient(config.databaseUrl, { max: 2 });
  const failed: string[] = [];
  try {
    const llm = createLlmClient(config, { logger: new DbLlmCallLogger(client.db) });
    const queue: StoryFile[] = [...todo];
    let done = 0;
    const worker = async () => {
      for (let story = queue.shift(); story; story = queue.shift()) {
        try {
          const translation = await translateStory(llm, story);
          await writeTranslation(story.id, translation);
          const stats = translationStats(translation);
          done += 1;
          console.log(
            `[translate] ${done}/${todo.length} ${story.id}: ${stats.sentences} sentences, ${stats.words} words`,
          );
        } catch (error) {
          failed.push(story.id);
          console.error(
            `[translate] ${story.id} failed: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, todo.length) }, worker));
  } finally {
    await client.close();
  }
  if (failed.length > 0) {
    console.error(`[translate] failed: ${failed.join(', ')} (run the command again to retry)`);
    process.exit(1);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof ConfigError ? `[translate] ${error.message}` : error);
  process.exit(1);
});
