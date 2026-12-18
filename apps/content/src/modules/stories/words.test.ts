import { describe, expect, it } from 'vitest';
import { oxfordIndex, storyOxfordWords } from './words.js';

describe('storyOxfordWords', () => {
  it('finds every inflection of the Oxford words, each word once', () => {
    const index = oxfordIndex(['spot', 'dog', 'ice cream', 'cat']);
    expect(storyOxfordWords(['She spotted a dog.', 'He spots the dogs.'], index).sort()).toEqual([
      'dog',
      'spot',
    ]);
  });
});
