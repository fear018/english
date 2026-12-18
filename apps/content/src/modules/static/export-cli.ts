import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CurriculumError, loadCurriculum } from '../curriculum/loader.js';
import { loadProfiles } from '../profiles/profiles.js';
import {
  loadStories,
  loadStoryGrammar,
  loadStoryTopics,
  loadStoryTranslations,
  loadStoryUsefulness,
} from '../stories/loader.js';
import { loadVerbs } from '../verbs/loader.js';
import { buildStaticData } from './build.js';

const DEFAULT_OUT_DIR = fileURLToPath(new URL('../../../../web/public/data', import.meta.url));

/**
 * Writes the data of the static site (stories, translations, Words, Grammar) as JSON into
 * apps/web/public/data (or the folder given). No database and no API keys needed.
 * Usage: pnpm static:export [-- <out dir>]
 */
async function main(): Promise<void> {
  const outArg = process.argv[2];
  const outDir = outArg ? resolve(process.env.INIT_CWD ?? process.cwd(), outArg) : DEFAULT_OUT_DIR;
  const units = await loadCurriculum();
  const stories = await loadStories(undefined, new Set(units.map((u) => u.id)));
  const translations = await loadStoryTranslations(stories);
  const grammar = await loadStoryGrammar(stories);
  const usefulness = await loadStoryUsefulness(stories);
  const topics = await loadStoryTopics(stories);
  const files = buildStaticData({
    units,
    stories,
    translations: translations.byId,
    grammar: grammar.byId,
    usefulness,
    topics,
    ...(await loadProfiles()),
    verbs: await loadVerbs(),
  });
  await rm(outDir, { recursive: true, force: true });
  for (const [path, content] of files) {
    const target = join(outDir, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, JSON.stringify(content));
  }
  console.log(
    `[static] ${files.size} files in ${outDir} (${stories.length} stories, ` +
      `${translations.byId.size} translated, ${grammar.byId.size} with grammar)`,
  );
  const unrated = stories.filter((s) => !(s.id in usefulness)).map((s) => s.id);
  if (unrated.length > 0) {
    console.log(`[static] no rating in story-usefulness.json (2 is used): ${unrated.join(', ')}`);
  }
  const withoutTopic = stories.filter((s) => !(s.id in topics)).map((s) => s.id);
  if (withoutTopic.length > 0) {
    console.log(`[static] no topic in story-topics.json (no badge): ${withoutTopic.join(', ')}`);
  }
  for (const [what, ids] of [
    ['translations', translations.stale],
    ['grammar', grammar.stale],
  ] as const) {
    if (ids.length > 0) console.log(`[static] outdated ${what} left out: ${ids.join(', ')}`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof CurriculumError ? `[static] ${error.message}` : error);
  process.exit(1);
});
