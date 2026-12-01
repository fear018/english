import { STORY_LEVELS, type StoryLevel, type StorySummary } from '@engt/shared';

/** Topic blocks of the reading path, in the same order as the speaking units. */
export const TOPIC_BLOCKS = [
  { title: 'Everyday life', lastUnit: 5 },
  { title: 'People, travel and goals', lastUnit: 10 },
  { title: 'Free time and interests', lastUnit: 16 },
  { title: 'Memories and the bigger picture', lastUnit: Number.POSITIVE_INFINITY },
] as const;

export interface PathStep {
  /** 1-based step number along the whole path. */
  number: number;
  level: StoryLevel;
  block: string;
  stories: StorySummary[];
  /** Stories of this step retold at least once. */
  retold: number;
}

export interface ReadingPath {
  steps: PathStep[];
  /** First story along the path that has not been retold yet. */
  next: StorySummary | null;
  /** Step number of `next`. */
  nextStep: number | null;
}

function blockIndex(unitOrder: number): number {
  const index = TOPIC_BLOCKS.findIndex((b) => unitOrder <= b.lastUnit);
  return index === -1 ? TOPIC_BLOCKS.length - 1 : index;
}

/**
 * Orders stories into a reading path: level by level (A2 → C1), and inside a level by topic
 * block following the unit order. Empty steps are left out.
 */
export function buildReadingPath(stories: StorySummary[]): ReadingPath {
  const steps: PathStep[] = [];
  for (const level of STORY_LEVELS) {
    TOPIC_BLOCKS.forEach((block, index) => {
      const items = stories
        .filter((s) => s.level === level && blockIndex(s.unitOrder) === index)
        .sort((a, b) => a.unitOrder - b.unitOrder || a.order - b.order);
      if (items.length === 0) return;
      steps.push({
        number: steps.length + 1,
        level,
        block: block.title,
        stories: items,
        retold: items.filter((s) => s.retells > 0).length,
      });
    });
  }
  for (const step of steps) {
    const next = step.stories.find((s) => s.retells === 0);
    if (next) return { steps, next, nextStep: step.number };
  }
  return { steps, next: null, nextStep: null };
}
