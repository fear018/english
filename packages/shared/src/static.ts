import type { PolishLevel } from './polish.js';

/*
 * The app is a static site: `pnpm static:export` writes every piece of data the web app reads
 * as JSON files under `data/` next to the built page. These are their paths.
 */

export const STATIC_PATHS = {
  stories: 'stories.json',
  story: (id: string) => `stories/${id}.json`,
  verbs: 'verbs.json',
  grammar: 'grammar.json',
  collocations: 'collocations.json',
  polish: (level: PolishLevel) => `polish-${level}.json`,
} as const;
