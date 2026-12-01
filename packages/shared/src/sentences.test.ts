import { describe, expect, it } from 'vitest';
import { splitSentences, wordKey, wordTokens } from './sentences.js';

describe('splitSentences', () => {
  it('splits on sentence ends, keeping dialogue tags and abbreviations together', () => {
    const text =
      '"Pickleball?" Mr. Daniels said. "Sam, I\'m seventy." "That\'s the whole point!" Nobody moved.';
    expect(splitSentences(text)).toEqual([
      '"Pickleball?" Mr. Daniels said.',
      '"Sam, I\'m seventy."',
      '"That\'s the whole point!"',
      'Nobody moved.',
    ]);
  });

  it('does not split after "Wait!" she said, initials or ellipses before lowercase', () => {
    expect(splitSentences('"Wait!" she said. It was 6 A.M. Monday. Well... maybe not.')).toEqual([
      '"Wait!" she said.',
      'It was 6 A.M. Monday.',
      'Well... maybe not.',
    ]);
  });

  it('keeps a paragraph without an end mark as one sentence and normalizes spaces', () => {
    expect(splitSentences('  Just one   line  ')).toEqual(['Just one line']);
    const paragraph = 'One. Two! Three?';
    expect(splitSentences(paragraph).join(' ')).toBe(paragraph);
  });
});

describe('wordTokens and wordKey', () => {
  it('finds words with apostrophes and hyphens', () => {
    expect(wordTokens("Maya's laid-back cat can’t.").map((t) => t.text)).toEqual([
      "Maya's",
      'laid-back',
      'cat',
      'can’t',
    ]);
    expect(wordKey('Can’t')).toBe("can't");
  });
});
