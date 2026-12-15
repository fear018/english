import { describe, expect, it } from 'vitest';
import type { CefrLevel } from '../wordlist/wordlist.js';
import { rankStories, type PriorityInput } from './priority.js';

const levels = new Map<string, CefrLevel>([
  ['the', 'A1'],
  ['refund', 'B1'],
  ['receipt', 'B1'],
  ['deadline', 'B1'],
  ['rugby', 'C1'],
]);

const story = (id: string, usefulness: number, words: string[], order = 1): PriorityInput => ({
  id,
  order,
  level: 'B1',
  usefulness,
  words,
});

function order(stories: PriorityInput[]): string[] {
  return [...rankStories(stories, levels)].sort((a, b) => a[1].rank - b[1].rank).map(([id]) => id);
}

describe('rankStories', () => {
  it('puts useful situations first when the words are equal', () => {
    expect(order([story('rare', 1, ['refund']), story('common', 3, ['refund'])])).toEqual([
      'common',
      'rare',
    ]);
  });

  it('sinks a story that repeats the words of a higher one', () => {
    const ranked = order([
      story('first', 2, ['refund', 'receipt'], 1),
      story('repeat', 2, ['refund', 'receipt'], 2),
      story('fresh', 2, ['deadline'], 3),
    ]);
    expect(ranked).toEqual(['first', 'fresh', 'repeat']);
  });

  it('ignores A1 words and values everyday words above rare ones', () => {
    expect(
      order([story('a1', 2, ['the']), story('c1', 2, ['rugby']), story('b1', 2, ['refund'])]),
    ).toEqual(['b1', 'c1', 'a1']);
  });

  it('splits each level into thirds and ranks levels separately', () => {
    const ranked = rankStories(
      [
        story('a', 3, []),
        story('b', 2, []),
        story('c', 1, []),
        { ...story('d', 1, []), level: 'B2' },
      ],
      levels,
    );
    expect(['a', 'b', 'c'].map((id) => ranked.get(id)?.priority)).toEqual([
      'high',
      'medium',
      'low',
    ]);
    expect(ranked.get('d')?.rank).toBe(1);
  });
});
