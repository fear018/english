import type { VlogOutline } from '@engt/shared';
import { describe, expect, it } from 'vitest';
import { advance, bestMatch, buildArc, pauseCue, scoreArc, toCue } from './arc.js';

const outline: VlogOutline = {
  opening: "Hi everyone, today I'm going to tell you about my busy Monday.",
  points: [
    { text: 'Missed the bus in the morning', phrases: ['I was running when the bus left.'] },
    { text: 'Big meeting with my new client', phrases: ['The meeting went really well.'] },
    { text: 'Cooking dinner with my sister', phrases: ['We cooked pasta together.'] },
  ],
  closing: 'That was my Monday, thanks for watching and see you next time.',
};

const arc = buildArc(outline);

describe('buildArc (R-42)', () => {
  it('orders opening, points, reaction, closing', () => {
    expect(arc.map((a) => a.kind)).toEqual([
      'opening',
      'point',
      'point',
      'point',
      'reaction',
      'closing',
    ]);
  });

  it('R-40: cues are at most 8 words', () => {
    for (const item of arc)
      expect(item.cue.replace('…', '').split(' ').length).toBeLessThanOrEqual(8);
    expect(toCue('one two three four five six seven eight nine ten')).toBe(
      'one two three four five six seven eight…',
    );
  });
});

describe('arc tracking (T-46)', () => {
  const transcript = [
    { text: "Hi everyone! Today I'm going to tell you about my Monday, it was busy.", expected: 0 },
    { text: 'So in the morning I missed the bus because I was running late.', expected: 1 },
    { text: 'Then I had a big meeting with a new client and it went really well.', expected: 2 },
    { text: 'In the evening my sister and I cooked pasta together for dinner.', expected: 3 },
    { text: 'Thanks for watching, see you next time!', expected: 5 },
  ];

  it('maps each utterance of a fixture transcript to the right outline item', () => {
    let state = { currentIndex: -1, completed: [] as number[] };
    for (const line of transcript) {
      const match = bestMatch(scoreArc(arc, line.text, state));
      expect(match?.index).toBe(line.expected);
      expect(match?.score).toBeGreaterThanOrEqual(0.35);
      state = advance(state, match?.index ?? -1);
    }
    expect(state.currentIndex).toBe(5);
    expect(state.completed).toEqual([0, 1, 2, 3, 4]);
  });

  it('gives low scores to unrelated talk', () => {
    const match = bestMatch(
      scoreArc(arc, 'Oh wait, my cat is here, hello cat.', { currentIndex: 1, completed: [0] }),
    );
    expect(match?.score ?? 0).toBeLessThan(0.35);
  });

  it('never moves backwards', () => {
    expect(advance({ currentIndex: 3, completed: [0, 1, 2] }, 1)).toEqual({
      currentIndex: 3,
      completed: [0, 1, 2],
    });
  });
});

describe('pauseCue (R-41)', () => {
  it('shows the opening before anything was said', () => {
    expect(pauseCue(arc, { currentIndex: -1, completed: [] }, false, 0)).toBe(arc[0]?.cue);
  });

  it('shows the next point when the current one was covered', () => {
    expect(pauseCue(arc, { currentIndex: 1, completed: [0] }, true, 0)).toBe(
      `Next: ${arc[2]?.cue}`,
    );
  });

  it('shows a connector to continue the same point', () => {
    expect(pauseCue(arc, { currentIndex: 1, completed: [0] }, false, 0)).toBe('And then…');
    expect(pauseCue(arc, { currentIndex: 1, completed: [0] }, false, 1)).toBe('After that…');
  });
});
