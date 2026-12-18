import type { GrammarTopic } from '@engt/shared';
import { describe, expect, it } from 'vitest';
import { grammarIndex, inlineParts, searchGrammar } from './search';

const topics: GrammarTopic[] = [
  {
    id: 'past',
    title: 'Past Simple',
    section: 'Tenses',
    priority: 'high',
    blocks: [
      { kind: 'text', text: 'В отрицаниях: **didn’t + глагол**, не used to.' },
      { kind: 'list', items: [{ text: 'He came.', ru: 'Он пришёл.' }] },
    ],
  },
  {
    id: 'used-to',
    title: 'Used to',
    section: 'Tenses',
    priority: 'medium',
    blocks: [
      {
        kind: 'table',
        rows: [
          ['Раньше', 'Сейчас'],
          ['I used to smoke', 'I don’t'],
        ],
      },
    ],
  },
];
const ids = (query: string) => searchGrammar(grammarIndex(topics), query).map((m) => m.topic.id);

describe('searchGrammar', () => {
  it('returns every topic for an empty query', () => {
    expect(ids('  ')).toEqual(['past', 'used-to']);
  });

  it('puts title matches before text matches', () => {
    expect(ids('used to')).toEqual(['used-to', 'past']);
  });

  it('ignores case, bold marks, apostrophe style and ё', () => {
    expect(ids("DIDN'T + глагол, не")).toEqual(['past']);
    expect(searchGrammar(grammarIndex(topics), 'пришел')[0]?.snippets).toEqual([
      'He came. — Он пришёл.',
    ]);
    expect(ids('nothing like this')).toEqual([]);
  });
});

describe('inlineParts', () => {
  it('splits bold parts', () => {
    expect(inlineParts('**for** = период')).toEqual([
      { text: 'for', bold: true },
      { text: ' = период', bold: false },
    ]);
  });
});
