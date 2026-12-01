import type { SentenceTranslation } from '@engt/shared';
import { describe, expect, it } from 'vitest';
import { lookupWord, readerParagraphs, sentencesBetween } from './lookup';

const sentence: SentenceTranslation = {
  text: "We'll figure it out, I can't promise more.",
  ru: 'Мы разберёмся, большего обещать не могу.',
  words: {
    "we'll": 'мы (будем)',
    figure: 'поймём',
    it: 'это',
    out: '(часть глагола)',
    "can't": 'не могу',
  },
  phrases: [
    { text: 'figure it out', ru: 'разобраться' },
    { text: "can't promise more", ru: 'большего не обещаю' },
  ],
};

describe('lookupWord', () => {
  it('returns the word in context and the phrase it belongs to', () => {
    expect(lookupWord(sentence, 'figure')).toEqual({
      word: 'figure',
      ru: 'поймём',
      phrase: { text: 'figure it out', ru: 'разобраться' },
    });
    expect(lookupWord(sentence, 'can’t').ru).toBe('не могу');
    expect(lookupWord(sentence, 'We’ll').phrase).toBeNull();
  });

  it('has no translation for an unknown word', () => {
    expect(lookupWord(sentence, 'banana')).toEqual({ word: 'banana', ru: null, phrase: null });
  });
});

describe('readerParagraphs and sentencesBetween', () => {
  it('numbers sentences across paragraphs, with or without a translation', () => {
    const paragraphs = readerParagraphs(['One. Two.', 'Three.'], null);
    expect(paragraphs.map((p) => p.map((s) => [s.index, s.text]))).toEqual([
      [
        [0, 'One.'],
        [1, 'Two.'],
      ],
      [[2, 'Three.']],
    ]);
    expect(paragraphs[0]?.[0]?.translation).toBeNull();
    expect(sentencesBetween(paragraphs, 2, 1).map((s) => s.text)).toEqual(['Two.', 'Three.']);

    const translated = readerParagraphs(
      ['Hi.'],
      [[{ text: 'Hi.', ru: 'Привет.', words: { hi: 'привет' }, phrases: [] }]],
    );
    expect(translated[0]?.[0]?.translation?.ru).toBe('Привет.');
  });
});
