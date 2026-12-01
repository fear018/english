import { describe, expect, it } from 'vitest';
import { findPhrase, lemmaCandidates, normalize, sameLemma, tokenize, wordCount } from './text.js';

/** Lemma candidates of every word, matched like the story coverage check. */
const seq = (text: string) => tokenize(text).map(lemmaCandidates);
const find = (text: string, phrase: string[]) =>
  findPhrase(seq(text), phrase.map(lemmaCandidates), 2, sameLemma);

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

describe('findPhrase', () => {
  it('finds consecutive and split phrasal verbs', () => {
    expect(find('I get up at seven', ['get', 'up'])).toEqual({ start: 1, end: 2 });
    expect(find("I still haven't figured it out", ['figure', 'out'])).not.toBeNull();
    expect(find('I ran into my old friend', ['run', 'into'])).not.toBeNull();
  });

  it('does not match words far apart or out of order', () => {
    expect(find('up early I get', ['get', 'up'])).toBeNull();
    expect(find('I get very very very tired and up', ['get', 'up'])).toBeNull();
  });
});

describe('wordCount', () => {
  it('ignores fillers', () => {
    expect(wordCount('Um, so, uh, I went home.')).toBe(4);
  });
});
