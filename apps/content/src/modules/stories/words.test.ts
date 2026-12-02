import type { StoryTranslation } from '@engt/shared';
import { describe, expect, it } from 'vitest';
import { oxfordIndex, storyWordOccurrences } from './words.js';

describe('storyWordOccurrences', () => {
  const index = oxfordIndex(['spot', 'figure', 'dog', 'according to']);

  it('finds Oxford words in any form with the first sentence and its translation', () => {
    const paragraphs = ['She spotted the dog. Dogs bark.', "We'll figure it out."];
    const translation: StoryTranslation = [
      [
        {
          text: 'She spotted the dog.',
          ru: '',
          words: { spotted: 'заметила', dog: 'собаку' },
          phrases: [],
        },
        { text: 'Dogs bark.', ru: '', words: { dogs: 'собаки' }, phrases: [] },
      ],
      [{ text: "We'll figure it out.", ru: '', words: { figure: 'разберёмся' }, phrases: [] }],
    ];
    const found = storyWordOccurrences(paragraphs, translation, index);
    expect(found).toEqual([
      {
        word: 'spot',
        sentence: 'She spotted the dog.',
        token: 'spotted',
        ru: 'заметила',
        count: 1,
      },
      { word: 'dog', sentence: 'She spotted the dog.', token: 'dog', ru: 'собаку', count: 2 },
      {
        word: 'figure',
        sentence: "We'll figure it out.",
        token: 'figure',
        ru: 'разберёмся',
        count: 1,
      },
    ]);
  });

  it('works without a translation (no Russian)', () => {
    expect(storyWordOccurrences(['A dog. Another one.'], null, index)).toEqual([
      { word: 'dog', sentence: 'A dog.', token: 'dog', ru: null, count: 1 },
    ]);
  });
});
