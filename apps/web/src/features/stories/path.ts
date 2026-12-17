import { STORY_LEVELS, type StoryLevel, type StorySummary } from '@engt/shared';

/**
 * The story tabs: first-person monologues to retell, separate everyday stories, and the serial
 * about a tech company.
 */
export type StoryCollection = 'storytelling' | 'everyday' | 'it';

/** Units that have their own tab; every other unit is an everyday story. */
const UNIT_COLLECTION: Partial<Record<string, StoryCollection>> = {
  storytelling: 'storytelling',
  'tech-company': 'it',
};

/** Collections read in story order, with one block per level. */
const SINGLE_BLOCK_TITLE: Partial<Record<StoryCollection, string>> = {
  storytelling: 'Talking about yourself',
  it: 'Life at a tech company',
};

/** Topic blocks of the everyday path, in the same order as the topic units. */
export const TOPIC_BLOCKS = [
  { title: 'Everyday life', lastUnit: 5 },
  { title: 'People, travel and goals', lastUnit: 10 },
  { title: 'Free time and interests', lastUnit: 16 },
  { title: 'Memories and the bigger picture', lastUnit: Number.POSITIVE_INFINITY },
] as const;

export function storyCollection(story: Pick<StorySummary, 'unitId'>): StoryCollection {
  return UNIT_COLLECTION[story.unitId] ?? 'everyday';
}

/** Page (menu tab) that lists the stories of a collection. */
export const COLLECTION_PATH: Record<StoryCollection, string> = {
  storytelling: '/storytelling',
  everyday: '/stories',
  it: '/it-stories',
};

export function storyPath(story: Pick<StorySummary, 'id' | 'unitId'>): string {
  return `${COLLECTION_PATH[storyCollection(story)]}/${story.id}`;
}

export interface PathStep {
  /** 1-based step number along the whole path. */
  number: number;
  level: StoryLevel;
  block: string;
  stories: StorySummary[];
  /** Stories of this step marked as read. */
  read: number;
}

export interface ReadingPath {
  steps: PathStep[];
  /** First story along the path that has not been read yet. */
  next: StorySummary | null;
  /** Step number of `next`. */
  nextStep: number | null;
}

function blockIndex(unitOrder: number): number {
  return TOPIC_BLOCKS.findIndex((b) => unitOrder <= b.lastUnit);
}

/** Groups the stories of one level into the blocks of their collection, in reading order. */
function levelBlocks(
  stories: StorySummary[],
  collection: StoryCollection,
): { title: string; stories: StorySummary[] }[] {
  const singleTitle = SINGLE_BLOCK_TITLE[collection];
  if (singleTitle) {
    return [{ title: singleTitle, stories: [...stories].sort((a, b) => a.order - b.order) }];
  }
  return TOPIC_BLOCKS.map((block, index) => ({
    title: block.title,
    stories: stories
      .filter((s) => blockIndex(s.unitOrder) === index)
      .sort((a, b) => a.priorityRank - b.priorityRank),
  }));
}

/**
 * Orders the stories of a collection into a reading path, level by level (A2 → C1). Everyday
 * stories go by topic block, the most useful first; storytelling and the IT serial go in story
 * order. Empty steps are left out.
 */
export function buildReadingPath(
  stories: StorySummary[],
  collection: StoryCollection,
): ReadingPath {
  const steps: PathStep[] = [];
  const own = stories.filter((s) => storyCollection(s) === collection);
  for (const level of STORY_LEVELS) {
    const blocks = levelBlocks(
      own.filter((s) => s.level === level),
      collection,
    );
    for (const block of blocks) {
      if (block.stories.length === 0) continue;
      steps.push({
        number: steps.length + 1,
        level,
        block: block.title,
        stories: block.stories,
        read: block.stories.filter((s) => s.readAt !== null).length,
      });
    }
  }
  for (const step of steps) {
    const next = step.stories.find((s) => s.readAt === null);
    if (next) return { steps, next, nextStep: step.number };
  }
  return { steps, next: null, nextStep: null };
}
