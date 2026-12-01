import { describe, expect, it } from 'vitest';
import { assembleGrammar, grammarRequest, storyTextHash } from './grammar.js';

const story = { id: 'test', paragraphs: ['I’m going home. She was reading.', 'Let’s go!'] };

describe('story grammar', () => {
  it('numbers the sentences for the prompt', () => {
    expect(grammarRequest('T', story.paragraphs, []).sentences).toEqual([
      'I’m going home.',
      'She was reading.',
      'Let’s go!',
    ]);
  });

  it('keeps known items once, with evidence that is really in the pointed sentence', () => {
    const file = assembleGrammar(
      story,
      {
        items: [
          { code: 'PROG', s: 1, w: "I'm going" },
          { code: 'PROG', s: 2, w: 'was reading' },
          { code: 'PAST_PROG', s: 1, w: 'was reading' },
          { code: 'UNKNOWN', s: 2, w: 'was' },
          { code: 'LETS', s: 9, w: 'Let’s' },
        ],
      },
      new Set(['PROG', 'PAST_PROG', 'LETS']),
    );
    expect(file).toEqual({
      id: 'test',
      text_hash: storyTextHash(story.paragraphs),
      items: [{ code: 'PROG', sentence: 'I’m going home.', match: "I'm going" }],
    });
  });

  it('hashes the text so edited stories are detected', () => {
    expect(storyTextHash(['a'])).not.toBe(storyTextHash(['b']));
    expect(storyTextHash(['a'])).toHaveLength(16);
  });
});
