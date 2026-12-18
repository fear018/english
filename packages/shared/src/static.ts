import { z } from 'zod';
import { libraryStoryRefSchema } from './library.js';

/*
 * The app is a static site: `pnpm static:export` writes every piece of data the web app reads
 * as JSON files under `data/` next to the built page. These are their paths.
 */

/** Words are split into files by first letter, so a word's stories load in one small file. */
export function wordShardKey(word: string): string {
  const first = word.charAt(0).toLowerCase();
  return /^[a-z]$/.test(first) ? first : '_';
}

/** File name of a grammar item (codes contain dots and underscores, nothing unsafe in URLs). */
export function grammarFileKey(code: string): string {
  return code.replace(/[^A-Za-z0-9._-]/g, '_');
}

export const STATIC_PATHS = {
  stories: 'stories.json',
  story: (id: string) => `stories/${id}.json`,
  words: 'words.json',
  wordShard: (word: string) => `words/${wordShardKey(word)}.json`,
  verbs: 'verbs.json',
  grammar: 'grammar.json',
  grammarItem: (code: string) => `grammar/${grammarFileKey(code)}.json`,
} as const;

/** `words/<letter>.json`: word → stories it occurs in. */
export const wordShardSchema = z.record(z.string(), z.array(libraryStoryRefSchema));
export type WordShard = z.infer<typeof wordShardSchema>;
