import type {
  GrammarGuide,
  PolishCourseFile,
  StoryBreakdown,
  StoryFile,
  StoryLevel,
} from '@engt/shared';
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
      time: 'past',
      blocks: [{ kind: 'text', text: 'Действие закончилось в прошлом.' }],
    },
  ],
};

const breakdown: StoryBreakdown = {
  parts: [
    {
      role: 'hook',
      what: 'Начало.',
      phrases: [{ text: 'She spotted', ru: 'Она заметила', template: 'She …' }],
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
    breakdowns: { late: breakdown },
    oxford: [
      { word: 'spot', pos: 'verb', level: 'B1' },
      { word: 'spot', pos: 'noun', level: 'B2' },
      { word: 'dog', pos: 'noun', level: 'A1' },
    ],
    profile: [{ word: 'cat', pos: 'noun', level: 'A1' }],
    verbs: { it: [{ verb: 'fix', ru: 'исправлять', example: 'I fixed it.' }], everyday: [] },
    grammarGuide,
    collocations,
    polish: new Map([
      ['a0', polish],
      ['a1', { ...polish, grammar: polish.reading }],
    ]),
  });
}

const line = { pl: 'Dzień dobry', ru: 'Добрый день' };
const polish: PolishCourseFile = {
  plan: [{ title: 'День 1', task: 'Читай.', links: [{ tab: 'phrases', id: 'hello' }] }],
  reading: [{ id: 'start', title: 'Старт', blocks: [{ kind: 'examples', items: [line] }] }],
  words: [],
  phrases: [{ id: 'hello', title: 'Привет', items: [{ line, example: line }] }],
  dialogues: [{ id: 'd', title: 'Д', situation: 'С', lines: [{ who: 'Anna', line }] }],
  grammar: [],
};

const collocations = {
  groups: [
    {
      id: 'make',
      title: 'Make',
      items: [
        {
          text: 'make a decision',
          ru: 'принять решение',
          level: 'B1' as const,
          example: 'I made it.',
        },
      ],
    },
  ],
};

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
      breakdown,
      retellPoints: ['a', 'b', 'c'],
      questions: ['q1', 'q2'],
    });
    expect(files.get('stories/hard.json')).toMatchObject({ translation: null, breakdown: null });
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

  it('writes the collocations as they are', () => {
    expect(build().get('collocations.json')).toEqual(collocations);
  });

  it('writes every level of the Polish course with a reading hint on every line', () => {
    const read = { ...line, read: 'джьень до́бры' };
    expect(build().get('polish-a0.json')).toMatchObject({
      reading: [{ blocks: [{ items: [read] }] }],
      phrases: [{ items: [{ line: read, example: read }] }],
      dialogues: [{ lines: [{ who: 'Anna', line: read }] }],
      grammar: [],
    });
    expect(build().get('polish-a1.json')).toMatchObject({
      grammar: [{ blocks: [{ items: [read] }] }],
    });
  });
});
