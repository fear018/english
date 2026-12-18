import type { GrammarGuide, StoryFile, StoryLevel } from '@engt/shared';
import { describe, expect, it } from 'vitest';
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

const grammarGuide: GrammarGuide = {
  topics: [
    {
      id: 'past-simple',
      title: 'Past Simple',
      section: 'Tenses',
      priority: 'high',
      blocks: [{ kind: 'text', text: 'Действие закончилось в прошлом.' }],
    },
  ],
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
    usefulness: { late: 3 },
    topics: { late: 'nature' },
    oxford: [
      { word: 'spot', pos: 'verb', level: 'B1' },
      { word: 'spot', pos: 'noun', level: 'B2' },
      { word: 'dog', pos: 'noun', level: 'A1' },
    ],
    profile: [{ word: 'cat', pos: 'noun', level: 'A1' }],
    verbs: { it: [{ verb: 'fix', ru: 'исправлять', example: 'I fixed it.' }], everyday: [] },
    grammarGuide,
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

  it('writes the grammar guide as it is', () => {
    expect(build().get('grammar.json')).toEqual(grammarGuide);
  });
});
