import { describe, expect, it } from 'vitest';
import { filterEntries, highlightParts } from './filter';

const words = [
  { word: 'spot', ru: 'заметить', level: 'B1', storyCount: 3 },
  { word: 'figure', ru: 'фигура', level: 'A2', storyCount: 0 },
  { word: 'sport', ru: null, level: 'A1', storyCount: 5 },
];
const text = (w: (typeof words)[number]) => [w.word, w.ru];

describe('filterEntries', () => {
  it('filters by search text (word or translation), level and presence in stories', () => {
    expect(
      filterEntries(words, { query: 'sp', level: 'all', presence: 'all' }, text).map((w) => w.word),
    ).toEqual(['spot', 'sport']);
    expect(
      filterEntries(words, { query: 'ЗАМ', level: 'all', presence: 'all' }, text).map(
        (w) => w.word,
      ),
    ).toEqual(['spot']);
    expect(
      filterEntries(words, { query: '', level: 'A1', presence: 'all' }, text).map((w) => w.word),
    ).toEqual(['sport']);
    expect(
      filterEntries(words, { query: '', level: 'all', presence: 'missing' }, text).map(
        (w) => w.word,
      ),
    ).toEqual(['figure']);
    expect(filterEntries(words, { query: '', level: 'all', presence: 'in' }, text)).toHaveLength(2);
  });
});

describe('highlightParts', () => {
  it('splits around the first match, ignoring case and curly apostrophes', () => {
    expect(highlightParts('She spotted it. Spotted!', 'spotted')).toEqual({
      before: 'She ',
      match: 'spotted',
      after: ' it. Spotted!',
    });
    expect(highlightParts('I’m gonna go', "I'm gonna").match).toBe('I’m gonna');
    expect(highlightParts('No match here', 'xyz')).toEqual({
      before: 'No match here',
      match: '',
      after: '',
    });
  });
});
