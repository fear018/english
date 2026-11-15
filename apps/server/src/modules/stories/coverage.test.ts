import { describe, expect, it } from 'vitest';
import {
  coveredWords,
  pickCandidates,
  presentGlossary,
  slugify,
  storyWordCount,
  type OxfordWord,
} from './coverage.js';

describe('coveredWords', () => {
  it('finds Oxford words in any inflection', () => {
    const words: OxfordWord[] = [
      { word: 'afford', level: 'B1' },
      { word: 'kid', level: 'A2' },
      { word: 'wildlife', level: 'B2' },
    ];
    expect(coveredWords("We couldn't afford it, so the kids stayed home.", words)).toEqual([
      'afford',
      'kid',
    ]);
  });
});

describe('pickCandidates', () => {
  const words: OxfordWord[] = [
    ...['a', 'b', 'c', 'd'].map((w) => ({ word: `b1${w}`, level: 'B1' as const })),
    ...['a', 'b'].map((w) => ({ word: `a2${w}`, level: 'A2' as const })),
    { word: 'c1x', level: 'C1' },
  ];

  it('takes mostly the main level, least seen first, and skips words seen enough', () => {
    const seen = new Map([
      ['b1a', 3],
      ['b1b', 1],
    ]);
    const picked = pickCandidates(words, seen, 'B1', 4, () => 0.5);
    expect(picked).toEqual(['b1c', 'b1d', 'b1b', 'a2a']);
    expect(picked).not.toContain('b1a');
    expect(picked).not.toContain('c1x');
  });
});

describe('presentGlossary', () => {
  it('keeps entries that occur in the text and drops duplicates', () => {
    const text = 'She finally figured it out and ended up laughing.';
    const glossary = [
      { text: 'figured it out', lemma: 'figure out' },
      { text: 'ended up', lemma: 'end up' },
      { text: 'ended up', lemma: 'end up' },
      { text: 'gave up', lemma: 'give up' },
    ];
    expect(presentGlossary(glossary, text).map((g) => g.lemma)).toEqual(['figure out', 'end up']);
  });
});

describe('helpers', () => {
  it('counts words and makes ids', () => {
    expect(storyWordCount(['One two three.', 'Four, five — six.'])).toBe(6);
    expect(slugify("Leo's Terrible, Horrible Night Shift!")).toBe(
      'leos-terrible-horrible-night-shift',
    );
  });
});
