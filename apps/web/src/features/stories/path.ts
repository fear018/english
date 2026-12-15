import { STORY_LEVELS, type StoryLevel, type StorySummary } from '@engt/shared';

/**
 * Topic blocks of the reading path, in path order. A block holds the units from `firstUnit` to
 * `lastUnit`. A serial (one ongoing story with the same characters) is read in story order.
 */
export const TOPIC_BLOCKS = [
  { title: 'Life at a tech company', firstUnit: 21, lastUnit: 21, serial: true },
  { title: 'Everyday life', firstUnit: 1, lastUnit: 5, serial: false },
  { title: 'People, travel and goals', firstUnit: 6, lastUnit: 10, serial: false },
  { title: 'Free time and interests', firstUnit: 11, lastUnit: 16, serial: false },
  { title: 'Memories and the bigger picture', firstUnit: 17, lastUnit: 20, serial: false },
] as const;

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
  const index = TOPIC_BLOCKS.findIndex((b) => unitOrder >= b.firstUnit && unitOrder <= b.lastUnit);
  return index === -1 ? TOPIC_BLOCKS.length - 1 : index;
}

/**
 * Orders stories into a reading path: level by level (A2 → C1), and inside a level by topic
 * block. Inside a block the most useful stories come first, except in a serial. Empty steps are left out.
 */
export function buildReadingPath(stories: StorySummary[]): ReadingPath {
  const steps: PathStep[] = [];
  for (const level of STORY_LEVELS) {
    TOPIC_BLOCKS.forEach((block, index) => {
      const items = stories
        .filter((s) => s.level === level && blockIndex(s.unitOrder) === index)
        .sort((a, b) => (block.serial ? a.order - b.order : a.priorityRank - b.priorityRank));
      if (items.length === 0) return;
      steps.push({
        number: steps.length + 1,
        level,
        block: block.title,
        stories: items,
        read: items.filter((s) => s.readAt !== null).length,
      });
    });
  }
  for (const step of steps) {
    const next = step.stories.find((s) => s.readAt === null);
    if (next) return { steps, next, nextStep: step.number };
  }
  return { steps, next: null, nextStep: null };
}
