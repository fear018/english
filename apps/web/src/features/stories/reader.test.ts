import { describe, expect, it } from 'vitest';
import { segmentParagraph, sentenceAt } from './reader';

describe('segmentParagraph', () => {
  it('marks glossary phrases and splits the rest into words', () => {
    const text = 'They ended up ordering pizza. Leo ended up asleep.';
    const segments = segmentParagraph(text, ['ended up', 'pizza']);
    expect(segments.filter((s) => s.kind === 'gloss').map((s) => s.text)).toEqual([
      'ended up',
      'pizza',
    ]);
    const words = segments.filter((s) => s.kind === 'word').map((s) => s.text);
    expect(words).toEqual(['They', 'ordering', 'Leo', 'ended', 'up', 'asleep']);
    expect(segments.map((s) => s.text).join('')).toBe(text);
  });

  it('keeps contractions and hyphenated words whole and ignores word parts', () => {
    const words = segmentParagraph("Maya's laid-back cat can't catch it.", ['cat'])
      .filter((s) => s.kind !== 'text')
      .map((s) => s.text);
    expect(words).toEqual(["Maya's", 'laid-back', 'cat', "can't", 'catch', 'it']);
  });
});

describe('sentenceAt', () => {
  it('returns the sentence around an offset', () => {
    const text = 'He set a timer. But he fell asleep! "Oh no," Maya said.';
    expect(sentenceAt(text, text.indexOf('asleep'))).toBe('But he fell asleep!');
    expect(sentenceAt(text, 0)).toBe('He set a timer.');
    expect(sentenceAt(text, text.indexOf('Maya'))).toBe('"Oh no," Maya said.');
  });
});
