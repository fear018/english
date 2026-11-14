import { describe, expect, it } from 'vitest';
import {
  contentLemmas,
  findPhrase,
  lemmas,
  lemmatize,
  normalize,
  tokenSetContainment,
  tokenSetSimilarity,
  tokenize,
  wordCount,
} from './text.js';

describe('normalize', () => {
  it('lowercases, strips punctuation and expands contractions', () => {
    expect(normalize("I'm late, aren't I? It's fine.")).toBe('i am late are not i it is fine');
    expect(normalize('We won’t go, they’ve left.')).toBe('we will not go they have left');
    expect(normalize("I can't, I'd rather stay.")).toBe('i can not i would rather stay');
  });

  it('drops possessive s', () => {
    expect(normalize("My sister's car")).toBe('my sister car');
  });
});

describe('tokenize', () => {
  it('removes fillers', () => {
    expect(tokenize('Um, I usually, uh, get up at... erm, seven.')).toEqual([
      'i',
      'usually',
      'get',
      'up',
      'at',
      'seven',
    ]);
  });

  it('splits hyphenated words', () => {
    expect(tokenize('a well-known place')).toEqual(['a', 'well', 'known', 'place']);
  });
});

describe('lemmatize', () => {
  it.each([
    ['went', 'go'],
    ['commutes', 'commute'],
    ['children', 'child'],
    ['was', 'be'],
    ['figured', 'figure'],
    ['chores', 'chore'],
    ['running', 'run'],
    ['seven', 'seven'],
  ])('%s -> %s', (word, lemma) => {
    expect(lemmatize(word)).toBe(lemma);
  });
});

describe('content lemmas', () => {
  it('keeps meaningful words only', () => {
    expect(contentLemmas('I have just finished my reports')).toEqual(['finish', 'report']);
    expect(lemmas("She's been working")).toEqual(['she', 'be', 'be', 'work']);
  });
});

describe('tokenSetSimilarity', () => {
  it('is 1 for the same idea with different word order and fillers', () => {
    expect(
      tokenSetSimilarity('Usually I take the bus to work.', 'um I take the bus to work usually'),
    ).toBe(1);
  });

  it('is high for inflected variants', () => {
    expect(
      tokenSetSimilarity('I usually commute by train.', 'She commutes by train usually.'),
    ).toBeGreaterThanOrEqual(0.7);
  });

  it('is low for unrelated sentences', () => {
    expect(
      tokenSetSimilarity('I usually commute by train.', 'My weekend plans include a trip.'),
    ).toBeLessThan(0.3);
  });

  it('is symmetric', () => {
    const a = 'I have already finished the report';
    const b = 'The report is finished';
    expect(tokenSetSimilarity(a, b)).toBe(tokenSetSimilarity(b, a));
  });
});

describe('tokenSetContainment', () => {
  it('counts a hint repeated inside a longer utterance', () => {
    expect(
      tokenSetContainment(
        "I've just finished the weekly report.",
        'Well, um, today I have just finished the weekly report, and then I went home early',
      ),
    ).toBe(1);
  });

  it('gives partial scores', () => {
    const score = tokenSetContainment(
      'I usually grab a quick breakfast at home.',
      'I usually grab coffee at the station',
    );
    expect(score).toBeCloseTo(0.4);
    expect(score).toBeLessThan(0.6);
  });
});

describe('findPhrase', () => {
  it('finds consecutive and split phrasal verbs', () => {
    expect(findPhrase(lemmas('I get up at seven'), ['get', 'up'])).toEqual({ start: 1, end: 2 });
    expect(findPhrase(lemmas("I still haven't figured it out"), ['figure', 'out'])).not.toBeNull();
    expect(findPhrase(lemmas('I ran into my old friend'), ['run', 'into'])).not.toBeNull();
  });

  it('does not match words far apart or out of order', () => {
    expect(findPhrase(lemmas('up early I get'), ['get', 'up'])).toBeNull();
    expect(findPhrase(lemmas('I get very very very tired and up'), ['get', 'up'])).toBeNull();
  });
});

describe('wordCount', () => {
  it('ignores fillers', () => {
    expect(wordCount('Um, so, uh, I went home.')).toBe(4);
  });
});
