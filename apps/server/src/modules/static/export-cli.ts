import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsvObjects } from '../../lib/csv.js';
import { CurriculumError, loadCurriculum } from '../curriculum/loader.js';
import { parseGrammarProfile } from '../profiles/grammar.js';
import {
  DEFAULT_PROFILES_DIR,
  PROFILE_FILES,
  parseOxfordList,
  parseVocabularyProfiles,
} from '../profiles/import.js';
import { loadStories, loadStoryGrammar, loadStoryTranslations } from '../stories/loader.js';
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
  const read = (file: string) => readFile(join(DEFAULT_PROFILES_DIR, file), 'utf8');
  const oxford = parseOxfordList(await read(PROFILE_FILES.oxford));
  const profile = parseVocabularyProfiles(
    await read(PROFILE_FILES.vocabulary),
    await read(PROFILE_FILES.vocabularyC),
  );
  const grammarItems = parseGrammarProfile(parseCsvObjects(await read(PROFILE_FILES.grammar)));

  const files = buildStaticData({
    units,
    stories,
    translations: translations.byId,
    grammar: grammar.byId,
    oxford,
    profile,
    grammarItems,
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
