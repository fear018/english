import { describe, expect, it } from 'vitest';
import { highlightParts } from './ModelStory';

describe('highlightParts', () => {
  it('highlights chunks case-insensitively, longest first', () => {
    expect(
      highlightParts('Honestly, I hit snooze like three times.', ['hit snooze', 'honestly']),
    ).toEqual([
      { text: 'Honestly', hit: true },
      { text: ', I ', hit: false },
      { text: 'hit snooze', hit: true },
      { text: ' like three times.', hit: false },
    ]);
  });

  it('escapes regex characters and handles no phrases', () => {
    expect(highlightParts('a (b) c', ['(b)'])).toEqual([
      { text: 'a ', hit: false },
      { text: '(b)', hit: true },
      { text: ' c', hit: false },
    ]);
    expect(highlightParts('plain', [])).toEqual([{ text: 'plain', hit: false }]);
  });
});
