import type { StoryLevel, StorySummary } from '@engt/shared';
import { describe, expect, it } from 'vitest';
import { buildReadingPath, storyPath } from './path';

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
    topic: null,
    wordCount: 500,
    glossaryCount: 20,
    priority: 'medium' as const,
    priorityRank: order,
    readAt: read ? '2026-12-01T10:00:00.000Z' : null,
  } satisfies StorySummary;
}

describe('buildReadingPath', () => {
  it('goes level by level, then by topic block, most useful first', () => {
    const path = buildReadingPath(
      [
        story('c1-food', 'C1', 11, 1),
        story('b2-routine', 'B2', 1, 2),
        story('b1-future', 'B1', 20, 3),
        story('b1-travel', 'B1', 8, 4),
        story('b1-work', 'B1', 3, 5),
        story('b1-routine', 'B1', 1, 6),
      ],
      'everyday',
    );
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

  it('keeps the IT serial apart from everyday stories, in story order', () => {
    const it = (id: string, order: number, priorityRank: number) => ({
      ...story(id, 'B1', 21, order),
      unitId: 'tech-company',
      priorityRank,
    });
    const stories = [
      it('episode-2', 163, 2),
      story('b1-routine', 'B1', 1, 1),
      it('episode-1', 162, 9),
    ];
    const ids = (collection: 'everyday' | 'it') =>
      buildReadingPath(stories, collection).steps.map((s) => s.stories.map((x) => x.id));
    expect(ids('it')).toEqual([['episode-1', 'episode-2']]);
    expect(ids('everyday')).toEqual([['b1-routine']]);
  });

  it('keeps the storytelling monologues in their own tab, level by level in story order', () => {
    const talk = (id: string, level: StoryLevel, order: number) => ({
      ...story(id, level, 22, order),
      unitId: 'storytelling',
      priorityRank: 100 - order,
    });
    const stories = [
      talk('talk-3', 'B2', 186),
      talk('talk-2', 'B1', 181),
      story('b1-routine', 'B1', 1, 1),
      talk('talk-1', 'B1', 180),
    ];
    const steps = buildReadingPath(stories, 'storytelling').steps;
    expect(steps.map((s) => s.stories.map((x) => x.id))).toEqual([
      ['talk-1', 'talk-2'],
      ['talk-3'],
    ]);
    expect(buildReadingPath(stories, 'everyday').steps).toHaveLength(1);
  });

  it('links a story to the tab it belongs to', () => {
    expect(storyPath({ id: 'a', unitId: 'tech-company' })).toBe('/it-stories/a');
    expect(storyPath({ id: 'c', unitId: 'storytelling' })).toBe('/storytelling/c');
    expect(storyPath({ id: 'b', unitId: 'work' })).toBe('/stories/b');
  });

  it('points to the first story not read yet and counts progress per step', () => {
    const path = buildReadingPath(
      [
        story('a', 'B1', 1, 1, true),
        story('b', 'B1', 2, 2, true),
        story('c', 'B1', 7, 3),
        story('d', 'B2', 1, 4),
      ],
      'everyday',
    );
    expect(path.next?.id).toBe('c');
    expect(path.nextStep).toBe(2);
    expect(path.steps[0]?.read).toBe(2);
  });

  it('has no next story when everything was read', () => {
    const path = buildReadingPath([story('a', 'B1', 1, 1, true)], 'everyday');
    expect(path.next).toBeNull();
    expect(path.nextStep).toBeNull();
  });
});
