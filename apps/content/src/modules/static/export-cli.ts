import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CurriculumError, loadCurriculum } from '../curriculum/loader.js';
import { loadCollocations } from '../collocations/loader.js';
import { loadGrammarGuide } from '../grammar/loader.js';
import { loadPolishCourses } from '../polish/loader.js';
import { loadProfiles } from '../profiles/profiles.js';
import {
  loadStories,
  loadStoryBreakdowns,
  loadStoryTopics,
  loadStoryTranslations,
  loadStoryUsefulness,
} from '../stories/loader.js';
import { loadVerbs } from '../verbs/loader.js';
import { buildStaticData } from './build.js';

const DEFAULT_OUT_DIR = fileURLToPath(new URL('../../../../web/public/data', import.meta.url));

/**
 * Writes the data of the static site (stories, translations, Verbs, Grammar, Collocations,
 * Polish) as JSON into apps/web/public/data (or the folder given). No database and no API keys needed.
 * Usage: pnpm static:export [-- <out dir>]
 */
async function main(): Promise<void> {
  const outArg = process.argv[2];
  const outDir = outArg ? resolve(process.env.INIT_CWD ?? process.cwd(), outArg) : DEFAULT_OUT_DIR;
  const units = await loadCurriculum();
  const stories = await loadStories(undefined, new Set(units.map((u) => u.id)));
  const translations = await loadStoryTranslations(stories);
  const usefulness = await loadStoryUsefulness(stories);
  const topics = await loadStoryTopics(stories);
  const breakdowns = await loadStoryBreakdowns(stories);
  const { oxford, profile } = await loadProfiles();
  const files = buildStaticData({
    units,
    stories,
    translations: translations.byId,
    usefulness,
    topics,
    breakdowns,
    oxford,
    profile,
    verbs: await loadVerbs(),
    grammarGuide: await loadGrammarGuide(),
    collocations: await loadCollocations(),
    polish: await loadPolishCourses(),
  });
  await rm(outDir, { recursive: true, force: true });
  for (const [path, content] of files) {
    const target = join(outDir, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, JSON.stringify(content));
  }
  console.log(
    `[static] ${files.size} files in ${outDir} (${stories.length} stories, ` +
      `${translations.byId.size} translated)`,
  );
  const unrated = stories.filter((s) => !(s.id in usefulness)).map((s) => s.id);
  if (unrated.length > 0) {
    console.log(`[static] no rating in story-usefulness.json (2 is used): ${unrated.join(', ')}`);
  }
  const withoutTopic = stories.filter((s) => !(s.id in topics)).map((s) => s.id);
  if (withoutTopic.length > 0) {
    console.log(`[static] no topic in story-topics.json (no badge): ${withoutTopic.join(', ')}`);
  }
  if (translations.stale.length > 0) {
    console.log(`[static] outdated translations left out: ${translations.stale.join(', ')}`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof CurriculumError ? `[static] ${error.message}` : error);
  process.exit(1);
});
