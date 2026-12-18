import type { StoryFile, StoryLevel } from '@engt/shared';
import { describe, expect, it } from 'vitest';
import type { GrammarProfileItem } from '../profiles/grammar.js';
import { buildStaticData } from './build.js';

function story(id: string, order: number, level: StoryLevel, paragraphs: string[]): StoryFile {
  return {
    id,
    order,
    title: `Title ${id}`,
    level,
    unit_id: 'routine',
    summary: 's',
    paragraphs,
    glossary: [{ text: 'spotted', lemma: 'spot', meaning: 'saw', ru: 'заметил' }],
    retell_points: ['a', 'b', 'c'],
    questions: ['q1', 'q2'],
  };
}

const grammarItem: GrammarProfileItem = {
  code: 'PAST.simple',
  name: 'Past simple',
  category: 'Tenses',
  level: 'A2',
  levelSource: 'egp',
  register: 'spoken',
  spokenAlternative: null,
  sort: 0,
};

function build() {
  return buildStaticData({
    units: [{ id: 'routine', order: 1, title: 'My day', level: 'B1', conversation_topics: [] }],
    stories: [
      story('late', 2, 'B1', ['She spotted a dog.']),
      story('hard', 1, 'B2', ['He spots the dogs.']),
    ],
    translations: new Map([
      [
        'late',
        [
          [
            {
              text: 'She spotted a dog.',
              ru: 'Она заметила собаку.',
              words: { spotted: 'заметила' },
              phrases: [],
            },
          ],
        ],
      ],
    ]),
    grammar: new Map([
      ['late', [{ code: 'PAST.simple', sentence: 'She spotted a dog.', match: 'spotted' }]],
    ]),
    usefulness: { late: 3 },
    topics: { late: 'nature' },
    oxford: [
      { word: 'spot', pos: 'verb', level: 'B1' },
      { word: 'spot', pos: 'noun', level: 'B2' },
      { word: 'dog', pos: 'noun', level: 'A1' },
    ],
    profile: [{ word: 'cat', pos: 'noun', level: 'A1' }],
    grammarItems: [grammarItem],
    verbs: { it: [{ verb: 'fix', ru: 'исправлять', example: 'I fixed it.' }], everyday: [] },
  });
}

describe('buildStaticData', () => {
  it('writes the story list and each story with its unit, glossary levels and translation', () => {
    const files = build();
    expect(files.get('stories.json')).toMatchObject({
      stories: [
        {
          id: 'late',
          unitTitle: 'My day',
          unitOrder: 1,
          topic: 'nature',
          wordCount: 4,
          priorityRank: 1,
          readAt: null,
        },
        { id: 'hard', topic: null },
      ],
    });
    expect(files.get('stories/late.json')).toMatchObject({
      paragraphs: ['She spotted a dog.'],
      glossary: [{ lemma: 'spot', level: 'B1' }],
      translation: [[{ ru: 'Она заметила собаку.' }]],
      retellPoints: ['a', 'b', 'c'],
      questions: ['q1', 'q2'],
    });
    expect(files.get('stories/hard.json')).toMatchObject({ translation: null });
  });

  it('lists Oxford words with their stories in reading-path order, split by first letter', () => {
    const files = build();
    expect(files.get('words.json')).toEqual({
      words: [
        { word: 'dog', level: 'A1', pos: ['noun'], storyCount: 2, ru: null },
        { word: 'spot', level: 'B1', pos: ['verb', 'noun'], storyCount: 2, ru: 'заметила' },
      ],
    });
    expect(files.get('words/s.json')).toEqual({
      spot: [
        {
          id: 'late',
          title: 'Title late',
          level: 'B1',
          sentence: 'She spotted a dog.',
          highlight: 'spotted',
          ru: 'заметила',
        },
        {
          id: 'hard',
          title: 'Title hard',
          level: 'B2',
          sentence: 'He spots the dogs.',
          highlight: 'spots',
          ru: null,
        },
      ],
    });
  });

  it('writes the verb list as it is', () => {
    expect(build().get('verbs.json')).toEqual({
      it: [{ verb: 'fix', ru: 'исправлять', example: 'I fixed it.' }],
      everyday: [],
    });
  });

  it('lists grammar items with the stories that use them', () => {
    const files = build();
    expect(files.get('grammar.json')).toMatchObject({
      items: [{ code: 'PAST.simple', storyCount: 1 }],
    });
    expect(files.get('grammar/PAST.simple.json')).toMatchObject({
      code: 'PAST.simple',
      stories: [{ id: 'late', highlight: 'spotted', ru: null }],
    });
  });
});
