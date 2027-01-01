import type { PolishLevel, StorySummary } from '@engt/shared';
// Type imports only (here and in collection.ts): vite.config.ts imports this module.
import { storyPath } from './features/stories/collection';

/** The menu tabs: each needs its own copy of index.html so GitHub Pages serves it with status 200. */
const TAB_PAGES = ['stories', 'storytelling', 'verbs', 'grammar', 'collocations'] as const;

/** The levels of the Polish course and the tabs of each (`features/polish`): /polish/a0/plan. */
export const POLISH_LEVEL_PAGES = ['a0', 'a1'] as const satisfies readonly PolishLevel[];
export const POLISH_PAGES = [
  'plan',
  'reading',
  'words',
  'phrases',
  'dialogues',
  'grammar',
] as const;

/** Tabs whose stories get a folder of pages: the tab is also served from that folder's index. */
const STORY_TABS = ['stories', 'storytelling'] as const;

/**
 * Files the build writes as copies of index.html (paths under dist/): 404.html for any other
 * path, one page per tab (Polish ones too) and one per story, so deep links are served with status 200, not 404.
 * A tab with a story folder also gets `<tab>/index.html`, in case the host redirects `/<tab>` to
 * the folder.
 */
export function staticPageCopies(stories: Pick<StorySummary, 'id' | 'unitId'>[]): string[] {
  return [
    '404.html',
    ...TAB_PAGES.map((tab) => `${tab}.html`),
    ...STORY_TABS.map((tab) => `${tab}/index.html`),
    ...POLISH_LEVEL_PAGES.flatMap((level) =>
      POLISH_PAGES.map((page) => `polish/${level}/${page}.html`),
    ),
    ...stories.map((story) => `${storyPath(story).replace(/^\//, '')}.html`),
  ];
}
