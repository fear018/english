import type { StorySummary } from '@engt/shared';
// Type imports only (here and in collection.ts): vite.config.ts imports this module.
import { storyPath } from './features/stories/collection';

/** The menu tabs: each needs its own copy of index.html so GitHub Pages serves it with status 200. */
const TAB_PAGES = ['stories', 'storytelling', 'verbs', 'grammar', 'collocations'] as const;

/** Tabs whose stories get a folder of pages: the tab is also served from that folder's index. */
const STORY_TABS = ['stories', 'storytelling'] as const;

/**
 * Files the build writes as copies of index.html (paths under dist/): 404.html for any other
 * path, one page per tab and one per story, so deep links are served with status 200, not 404.
 * A tab with a story folder also gets `<tab>/index.html`, in case the host redirects `/<tab>` to
 * the folder.
 */
export function staticPageCopies(stories: Pick<StorySummary, 'id' | 'unitId'>[]): string[] {
  return [
    '404.html',
    ...TAB_PAGES.map((tab) => `${tab}.html`),
    ...STORY_TABS.map((tab) => `${tab}/index.html`),
    ...stories.map((story) => `${storyPath(story).replace(/^\//, '')}.html`),
  ];
}
