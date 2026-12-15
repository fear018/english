import { STORY_LEVELS, type StoryLevel, type StoryPriority } from '@engt/shared';
import type { CefrLevel } from '../wordlist/wordlist.js';

export interface PriorityInput {
  id: string;
  order: number;
  level: StoryLevel;
  /** 1–3: how likely the reader is to be in such a situation. */
  usefulness: number;
  /** Oxford headwords of the story. */
  words: string[];
}

export interface RankedStory {
  priority: StoryPriority;
  /** Place inside the level, 1 = most useful. */
  rank: number;
}

/**
 * What meeting a new word is worth. A1 words are known by B1 and are in every story anyway; after
 * that, the lower the level, the more often the word is needed in real life.
 */
const WORD_VALUE: Record<CefrLevel, number> = { A1: 0, A2: 2, B1: 3, B2: 2, C1: 1, C2: 0 };

/**
 * Ranks the stories of each level by usefulness: half the situation, half the useful words that
 * no higher-ranked story (or lower level) has had yet, so stories repeating the same words sink.
 * The top third of a level is high priority, the bottom third low.
 */
export function rankStories(
  stories: PriorityInput[],
  wordLevels: Map<string, CefrLevel>,
): Map<string, RankedStory> {
  const result = new Map<string, RankedStory>();
  const met = new Set<string>();
  const newWordValue = (story: PriorityInput) =>
    story.words.reduce((sum, word) => {
      const level = wordLevels.get(word);
      return level && !met.has(word) ? sum + WORD_VALUE[level] : sum;
    }, 0);

  for (const level of STORY_LEVELS) {
    const left = stories.filter((s) => s.level === level).sort((a, b) => a.order - b.order);
    const total = left.length;
    const most = Math.max(1, ...left.map(newWordValue));
    const score = (s: PriorityInput) => (s.usefulness - 1) / 2 + newWordValue(s) / most;
    for (let rank = 1; rank <= total; rank++) {
      const scores = left.map(score);
      const [best] = left.splice(scores.indexOf(Math.max(...scores)), 1);
      if (!best) break;
      for (const word of best.words) met.add(word);
      const priority = rank <= total / 3 ? 'high' : rank <= (total * 2) / 3 ? 'medium' : 'low';
      result.set(best.id, { priority, rank });
    }
  }
  return result;
}
