import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { StoryFile } from '@engt/shared';
import { asc } from 'drizzle-orm';
import { ConfigError, loadConfig, loadEnvFile } from '../../config/index.js';
import { createDbClient } from '../../db/client.js';
import { grammarProfileItems } from '../../db/schema/index.js';
import { storyGrammarPrompt } from '../../prompts/story-grammar.js';
import { runJsonPrompt } from '../../prompts/types.js';
import { createLlmClient, DbLlmCallLogger } from '../../providers/llm/index.js';
import { assembleGrammar, grammarRequest } from './grammar.js';
import { DEFAULT_GRAMMAR_DIR, loadStories, loadStoryGrammar } from './loader.js';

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
 * Maps stories to the grammar profile once (main model) and writes
 * curriculum/story-grammar/<id>.json for stories without a current file.
 * Usage: pnpm stories:grammar [-- --force] [--limit N] [--concurrency N]
 * Then run pnpm curriculum:sync to load them.
 */
async function main(): Promise<void> {
  const { force, limit, concurrency } = parseArgs(process.argv.slice(2));
  const config = loadConfig();
  if (config.providers.mock) throw new Error('Needs real providers (MOCK_PROVIDERS=false)');
  const stories = await loadStories();
  const existing = await loadStoryGrammar(stories);
  const todo = stories.filter((s) => force || !existing.byId.has(s.id)).slice(0, limit);
  console.log(`[grammar] ${todo.length} of ${stories.length} stories to analyse`);

  const client = createDbClient(config.databaseUrl, { max: 2 });
  const failed: string[] = [];
  try {
    const items = await client.db
      .select({
        code: grammarProfileItems.code,
        name: grammarProfileItems.name,
        category: grammarProfileItems.category,
        level: grammarProfileItems.level,
      })
      .from(grammarProfileItems)
      .orderBy(asc(grammarProfileItems.sort));
    if (items.length === 0) throw new Error('Grammar profile not loaded: run pnpm profiles:import');
    const codes = new Set(items.map((i) => i.code));
    const llm = createLlmClient(config, { logger: new DbLlmCallLogger(client.db) });
    await mkdir(DEFAULT_GRAMMAR_DIR, { recursive: true });

    const queue: StoryFile[] = [...todo];
    let done = 0;
    const worker = async () => {
      for (let story = queue.shift(); story; story = queue.shift()) {
        try {
          const output = await runJsonPrompt(
            llm,
            storyGrammarPrompt,
            grammarRequest(story.title, story.paragraphs, items),
          );
          const file = assembleGrammar(story, output, codes);
          await writeFile(
            join(DEFAULT_GRAMMAR_DIR, `${story.id}.json`),
            `${JSON.stringify(file, null, 1)}\n`,
          );
          done += 1;
          console.log(`[grammar] ${done}/${todo.length} ${story.id}: ${file.items.length} items`);
        } catch (error) {
          failed.push(story.id);
          console.error(
            `[grammar] ${story.id} failed: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, todo.length) }, worker));
  } finally {
    await client.close();
  }
  if (failed.length > 0) {
    console.error(`[grammar] failed: ${failed.join(', ')} (run the command again to retry)`);
    process.exit(1);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof ConfigError ? `[grammar] ${error.message}` : error);
  process.exit(1);
});
