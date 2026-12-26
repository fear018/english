import type { StorySummary } from '@engt/shared';

/*
 * Story tabs and story URLs. Only type imports here: vite.config.ts uses this module through
 * static-pages.ts, and the config is loaded without the `source` condition of @engt/shared.
 */

/** The story tabs: first-person monologues to retell, and all the other stories. */
export type StoryCollection = 'storytelling' | 'everyday';

export function storyCollection(story: Pick<StorySummary, 'unitId'>): StoryCollection {
  return story.unitId === 'storytelling' ? 'storytelling' : 'everyday';
}

/** Page (menu tab) that lists the stories of a collection. */
export const COLLECTION_PATH: Record<StoryCollection, string> = {
  storytelling: '/storytelling',
  everyday: '/stories',
};

export function storyPath(story: Pick<StorySummary, 'id' | 'unitId'>): string {
  return `${COLLECTION_PATH[storyCollection(story)]}/${story.id}`;
}
