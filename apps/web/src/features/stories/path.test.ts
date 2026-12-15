import type { StoryLevel, StorySummary } from '@engt/shared';
import { describe, expect, it } from 'vitest';
import { buildReadingPath } from './path';

function story(id: string, level: StoryLevel, unitOrder: number, order: number, read = false) {
  return {
    id,
    order,
    title: id,
    level,
    unitId: `unit-${unitOrder}`,
    unitTitle: `Unit ${unitOrder}`,
    unitOrder,
    summary: '',
    wordCount: 500,
    glossaryCount: 20,
    priority: 'medium' as const,
    priorityRank: order,
    readAt: read ? '2026-12-01T10:00:00.000Z' : null,
  } satisfies StorySummary;
}

describe('buildReadingPath', () => {
  it('goes level by level, then by topic block, most useful first', () => {
    const path = buildReadingPath([
      story('c1-food', 'C1', 11, 1),
      story('b2-routine', 'B2', 1, 2),
      story('b1-future', 'B1', 20, 3),
      story('b1-travel', 'B1', 8, 4),
      story('b1-work', 'B1', 3, 5),
      story('b1-routine', 'B1', 1, 6),
    ]);
    expect(path.steps.map((s) => [s.number, s.level, s.block, s.stories.map((x) => x.id)])).toEqual(
      [
        [1, 'B1', 'Everyday life', ['b1-work', 'b1-routine']],
        [2, 'B1', 'People, travel and goals', ['b1-travel']],
        [3, 'B1', 'Memories and the bigger picture', ['b1-future']],
        [4, 'B2', 'Everyday life', ['b2-routine']],
        [5, 'C1', 'Free time and interests', ['c1-food']],
      ],
    );
  });

  it('puts the tech company serial first in its level, in story order', () => {
    const path = buildReadingPath([
      story('b1-routine', 'B1', 1, 1),
      { ...story('episode-2', 'B1', 21, 163), priorityRank: 2 },
      { ...story('episode-1', 'B1', 21, 162), priorityRank: 9 },
    ]);
    expect(path.steps.map((s) => [s.block, s.stories.map((x) => x.id)])).toEqual([
      ['Life at a tech company', ['episode-1', 'episode-2']],
      ['Everyday life', ['b1-routine']],
    ]);
  });

  it('points to the first story not read yet and counts progress per step', () => {
    const path = buildReadingPath([
      story('a', 'B1', 1, 1, true),
      story('b', 'B1', 2, 2, true),
      story('c', 'B1', 7, 3),
      story('d', 'B2', 1, 4),
    ]);
    expect(path.next?.id).toBe('c');
    expect(path.nextStep).toBe(2);
    expect(path.steps[0]?.read).toBe(2);
  });

  it('has no next story when everything was read', () => {
    const path = buildReadingPath([story('a', 'B1', 1, 1, true)]);
    expect(path.next).toBeNull();
    expect(path.nextStep).toBeNull();
  });
});
