import type { StoryLevel, StorySummary } from '@engt/shared';
import { describe, expect, it } from 'vitest';
import { buildReadingPath } from './path';

function story(id: string, level: StoryLevel, unitOrder: number, order: number, retells = 0) {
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
    retells,
  } satisfies StorySummary;
}

describe('buildReadingPath', () => {
  it('goes level by level, then by topic block in unit order', () => {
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
        [1, 'B1', 'Everyday life', ['b1-routine', 'b1-work']],
        [2, 'B1', 'People, travel and goals', ['b1-travel']],
        [3, 'B1', 'Memories and the bigger picture', ['b1-future']],
        [4, 'B2', 'Everyday life', ['b2-routine']],
        [5, 'C1', 'Free time and interests', ['c1-food']],
      ],
    );
  });

  it('points to the first story not retold yet and counts progress per step', () => {
    const path = buildReadingPath([
      story('a', 'B1', 1, 1, 2),
      story('b', 'B1', 2, 2, 1),
      story('c', 'B1', 7, 3),
      story('d', 'B2', 1, 4),
    ]);
    expect(path.next?.id).toBe('c');
    expect(path.nextStep).toBe(2);
    expect(path.steps[0]?.retold).toBe(2);
  });

  it('has no next story when everything was retold', () => {
    const path = buildReadingPath([story('a', 'B1', 1, 1, 1)]);
    expect(path.next).toBeNull();
    expect(path.nextStep).toBeNull();
  });
});
