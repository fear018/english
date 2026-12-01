import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STORY_LEVELS, storyFileSchema, type StoryFile, type StoryLevel } from '@engt/shared';
import { eq } from 'drizzle-orm';
import { ConfigError, loadConfig, loadEnvFile } from '../../config/index.js';
import { createDbClient } from '../../db/client.js';
import { vocabLevels } from '../../db/schema/index.js';
import { storyEditPrompt, storyPrompt } from '../../prompts/story.js';
import { runJsonPrompt } from '../../prompts/types.js';
import { createLlmClient, DbLlmCallLogger } from '../../providers/llm/index.js';
import { loadCurriculum } from '../curriculum/loader.js';
import { cefrIndex, type CefrLevel } from '../wordlist/wordlist.js';
import {
  coveredWords,
  pickCandidates,
  presentGlossary,
  slugify,
  storyWordCount,
  type OxfordWord,
} from './coverage.js';
import { DEFAULT_STORIES_DIR, loadStories } from './loader.js';
import { translateStory, writeTranslation } from './translator.js';

loadEnvFile([fileURLToPath(new URL('../../../../../.env', import.meta.url))]);

/** Candidate words offered to the writer per story. */
const CANDIDATES = 70;

function parseArgs(argv: string[]): { count: number; levels: StoryLevel[]; reedit: boolean } {
  let count = 10;
  let reedit = false;
  let levels: StoryLevel[] = ['B1', 'B2'];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = argv[i + 1];
    if (arg === '--reedit') {
      reedit = true;
    } else if (arg === '--count' && value) {
      count = Math.max(1, Math.min(50, Number.parseInt(value, 10) || 10));
      i++;
    } else if (arg === '--levels' && value) {
      levels = value
        .split(',')
        .map((l) => l.trim().toUpperCase())
        .filter((l): l is StoryLevel => (STORY_LEVELS as readonly string[]).includes(l));
      i++;
    }
  }
  if (levels.length === 0) throw new Error('--levels must list A2, B1, B2 or C1');
  return { count, levels, reedit };
}

/**
 * Generates graded reading stories (author pass + editor pass) into curriculum/stories.
 * Usage: pnpm stories:generate -- --count 10 --levels B1,B2
 *        pnpm stories:generate -- --reedit   (one more editor pass over existing stories)
 * Each new story is also translated for the reader. Then run pnpm curriculum:sync to load them.
 */
async function main(): Promise<void> {
  const { count, levels, reedit } = parseArgs(process.argv.slice(2));
  const config = loadConfig();
  if (config.providers.mock)
    throw new Error('Story generation needs real providers (MOCK_PROVIDERS=false)');
  const client = createDbClient(config.databaseUrl, { max: 1 });
  try {
    const db = client.db;
    const llm = createLlmClient(config, { logger: new DbLlmCallLogger(db) });
    const units = await loadCurriculum();
    const existing: StoryFile[] = await loadStories(DEFAULT_STORIES_DIR);

    if (reedit) {
      // Another editor pass over every existing story (after the editor prompt improved).
      const names = (await readdir(DEFAULT_STORIES_DIR)).filter((f) => f.endsWith('.json'));
      for (const story of existing) {
        const name = names.find((n) => n.endsWith(`-${story.id}.json`));
        if (!name) continue;
        const edit = await runJsonPrompt(llm, storyEditPrompt, {
          level: story.level,
          title: story.title,
          paragraphs: story.paragraphs,
          words: story.glossary.map((g) => g.lemma),
        });
        const file = storyFileSchema.parse({
          ...story,
          paragraphs: edit.paragraphs,
          glossary: presentGlossary(story.glossary, edit.paragraphs.join('\n')),
        });
        await writeFile(join(DEFAULT_STORIES_DIR, name), `${JSON.stringify(file, null, 2)}\n`);
        console.log(`[stories] re-edited ${name}: ${edit.changes.length} edits`);
      }
      return;
    }

    const rows = await db
      .select({ word: vocabLevels.word, level: vocabLevels.level })
      .from(vocabLevels)
      .where(eq(vocabLevels.source, 'oxford'));
    const lowest = new Map<string, CefrLevel>();
    for (const row of rows) {
      const current = lowest.get(row.word);
      if (!current || cefrIndex(row.level) < cefrIndex(current)) lowest.set(row.word, row.level);
    }
    const oxford: OxfordWord[] = [...lowest].map(([word, level]) => ({ word, level }));
    if (oxford.length === 0) throw new Error('Oxford list not loaded: run pnpm profiles:import');

    const appearances = new Map<string, number>();
    const countWords = (paragraphs: string[]) => {
      for (const word of coveredWords(paragraphs.join('\n'), oxford)) {
        appearances.set(word, (appearances.get(word) ?? 0) + 1);
      }
    };
    for (const story of existing) countWords(story.paragraphs);

    let order = existing.reduce((max, s) => Math.max(max, s.order), 0);
    const titles = existing.map((s) => s.title);
    const ids = new Set(existing.map((s) => s.id));

    for (let i = 0; i < count; i++) {
      order += 1;
      const level = levels[i % levels.length] ?? 'B1';
      const unit = units[(order - 1) % units.length];
      if (!unit) throw new Error('No units loaded');
      const candidates = pickCandidates(oxford, appearances, level, CANDIDATES);
      const draft = await runJsonPrompt(llm, storyPrompt, {
        level,
        unitTitle: unit.title,
        topics: unit.conversation_topics,
        candidates,
        earlierTitles: titles.slice(-30),
      });
      const edit = await runJsonPrompt(llm, storyEditPrompt, {
        level,
        title: draft.title,
        paragraphs: draft.paragraphs,
        words: draft.glossary.map((g) => g.lemma),
      });
      const text = edit.paragraphs.join('\n');
      let id = slugify(draft.title) || `story-${order}`;
      while (ids.has(id)) id = `${id}-${order}`;
      const file = storyFileSchema.parse({
        id,
        order,
        title: draft.title,
        level,
        unit_id: unit.id,
        summary: draft.summary,
        paragraphs: edit.paragraphs,
        glossary: presentGlossary(draft.glossary, text).slice(0, 60),
        retell_points: draft.retell_points,
        questions: draft.questions,
      });
      const name = `${String(order).padStart(3, '0')}-${id}.json`;
      await writeFile(join(DEFAULT_STORIES_DIR, name), `${JSON.stringify(file, null, 2)}\n`);
      ids.add(id);
      titles.push(file.title);
      const before = new Set([...appearances.keys()]);
      countWords(file.paragraphs);
      const fresh = [...appearances.keys()].filter((w) => !before.has(w)).length;
      console.log(
        `[stories] ${name}: ${level}, ${storyWordCount(file.paragraphs)} words, ` +
          `${file.glossary.length} glossary, ${fresh} new Oxford words, ${edit.changes.length} edits`,
      );
      try {
        await writeTranslation(file.id, await translateStory(llm, file));
      } catch (error) {
        console.error(
          `[stories] ${file.id}: translation failed (run pnpm stories:translate later): ` +
            (error instanceof Error ? error.message : String(error)),
        );
      }
    }
    const covered = oxford.filter((w) => (appearances.get(w.word) ?? 0) > 0).length;
    console.log(`[stories] Oxford words covered by all stories: ${covered} / ${oxford.length}`);
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof ConfigError ? `[stories] ${error.message}` : error);
  process.exit(1);
});
