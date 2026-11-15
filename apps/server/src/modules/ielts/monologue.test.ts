import { describe, expect, it } from 'vitest';
import {
  closingTask,
  coveredPoints,
  monologueStats,
  nextNudge,
  pickRandomCard,
  pointKeys,
  shouldEndOnSilence,
} from './monologue.js';

const card = {
  title: 'Describe a normal weekday in your life.',
  points: [
    'what time you get up and what you do first',
    'how you get to work or school',
    'what you usually do in the evening',
  ],
  closing: "and explain what you like or don't like about your routine.",
};

describe('coveredPoints', () => {
  it('finds points by shared content words', () => {
    expect(coveredPoints(card, 'I usually get up at seven and first I make coffee.')).toEqual([0]);
    expect(
      coveredPoints(card, 'I take the bus to work. In the evening I usually cook and watch TV.'),
    ).toEqual([1, 2]);
    expect(coveredPoints(card, '')).toEqual([]);
  });
});

describe('pointKeys', () => {
  it('keeps phrasal verbs and drops weak words', () => {
    expect(pointKeys('what time you get up and what you do first')).toEqual([
      ['time'],
      ['get', 'up'],
      ['first'],
    ]);
    expect(pointKeys('how you get to work or school')).toEqual([['work'], ['school']]);
  });
});

describe('monologueStats', () => {
  it('sums words and speaking time', () => {
    expect(
      monologueStats([
        { text: 'I get up at seven.', startMs: 1000, endMs: 3000 },
        { text: 'Then I go to work.', startMs: 4000, endMs: 5500 },
        { text: 'Yeah.', startMs: null, endMs: null },
      ]),
    ).toEqual({ words: 11, speakingMs: 3500 });
  });
});

describe('nextNudge', () => {
  it('asks for uncovered points, then the closing, then generic prompts', () => {
    const start = { closingNudged: false, genericIndex: 0 };
    expect(nextNudge(card, [0], start).text).toBe(
      'Maybe talk about how you get to work or school.',
    );
    const closing = nextNudge(card, [0, 1, 2], start);
    expect(closing.text).toBe("Now maybe explain what you like or don't like about your routine.");
    expect(closing.closingNudged).toBe(true);
    const generic = nextNudge(card, [0, 1, 2], closing);
    expect(generic.genericIndex).toBe(1);
    expect(generic.text).toMatch(/example/);
  });

  it('strips the leading "and" of the closing', () => {
    expect(closingTask('and explain why you like it.')).toBe('explain why you like it');
  });
});

describe('shouldEndOnSilence', () => {
  it('ends only after the minimum time and a nudge that got no answer', () => {
    expect(shouldEndOnSilence(30_000, 45, 1)).toBe(false);
    expect(shouldEndOnSilence(50_000, 45, 0)).toBe(false);
    expect(shouldEndOnSilence(50_000, 45, 1)).toBe(true);
  });
});

describe('pickRandomCard', () => {
  const cards = [
    { unitId: 'a', title: 'Card 1' },
    { unitId: 'a', title: 'Card 2' },
    { unitId: 'b', title: 'Card 3' },
  ];

  it('skips recently used cards', () => {
    expect(pickRandomCard(cards, ['Card 1', 'Card 2'], () => 0.99)).toEqual(cards[2]);
    expect(pickRandomCard(cards, ['Card 1'], () => 0)).toEqual(cards[1]);
  });

  it('allows all cards again when every card was used, and handles no cards', () => {
    expect(pickRandomCard(cards, ['Card 1', 'Card 2', 'Card 3'], () => 0)).toEqual(cards[0]);
    expect(pickRandomCard([], [], () => 0)).toBeNull();
  });
});
