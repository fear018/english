import {
  grammarDetailSchema,
  grammarListResponseSchema,
  wordDetailSchema,
  wordListResponseSchema,
  type StoryFile,
  type StoryTranslation,
} from '@engt/shared';
import { afterEach, describe, expect, it } from 'vitest';
import type { App } from '../../app.js';
import { grammarProfileItems, vocabLevels } from '../../db/schema/index.js';
import { buildTestApp } from '../../test/app.js';
import { useTestDb } from '../../test/db.js';
import { unitFixture } from '../../test/fixtures.js';
import { syncCurriculum } from '../curriculum/sync.js';
import { syncStoryLibrary } from '../stories/library-sync.js';
import { syncStories } from '../stories/sync.js';

const testDb = useTestDb();
let app: App | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

const story: StoryFile = {
  id: 'dog-day',
  order: 1,
  title: 'Dog Day',
  level: 'B1',
  unit_id: unitFixture().id,
  summary: 'Maya spots a dog.',
  paragraphs: ['Maya spotted a dog. The dogs were running.'],
  glossary: [],
  retell_points: ['a', 'b', 'c'],
  questions: ['q1', 'q2'],
};

async function setup() {
  const { db } = testDb.client;
  await syncCurriculum(db, [unitFixture()]);
  await db.insert(vocabLevels).values([
    { word: 'spot', pos: 'verb', level: 'B1', source: 'oxford' },
    { word: 'spot', pos: 'noun', level: 'A2', source: 'oxford' },
    { word: 'dog', pos: 'noun', level: 'A1', source: 'oxford' },
    { word: 'rare', pos: 'adjective', level: 'C1', source: 'oxford' },
    { word: 'maya', pos: '', level: 'C2', source: 'profile' },
  ]);
  const item = { levelSource: 'cefrj', register: 'spoken', spokenAlternative: null };
  await db.insert(grammarProfileItems).values([
    {
      code: 'PAST_PROG',
      name: 'PAST PROGRESSIVE',
      category: 'AFF. DEC.',
      level: 'A2',
      sort: 1,
      ...item,
    },
    { code: 'PASSIVE', name: 'PASSIVE', category: 'AFF. DEC.', level: 'B1', sort: 2, ...item },
  ]);
  const translation: StoryTranslation = [
    [
      {
        text: 'Maya spotted a dog.',
        ru: '',
        words: { spotted: 'заметила', dog: 'собаку' },
        phrases: [],
      },
      { text: 'The dogs were running.', ru: '', words: { dogs: 'собаки' }, phrases: [] },
    ],
  ];
  await syncStories(db, [story]);
  await syncStoryLibrary(
    db,
    [story],
    new Map([[story.id, translation]]),
    new Map([
      [
        story.id,
        [
          { code: 'PAST_PROG', sentence: 'The dogs were running.', match: 'were running' },
          { code: 'GONE', sentence: 'x', match: 'x' },
        ],
      ],
    ]),
  );
  app = await buildTestApp({ db });
  return app;
}

describe('words and grammar library', () => {
  it('lists Oxford words with their lowest level, stories and translation', async () => {
    const server = await setup();
    const list = wordListResponseSchema.parse((await server.inject('/api/words')).json());
    expect(list.words).toEqual([
      { word: 'dog', level: 'A1', pos: ['noun'], storyCount: 1, ru: 'собаку' },
      { word: 'spot', level: 'A2', pos: ['verb', 'noun'], storyCount: 1, ru: 'заметила' },
      { word: 'rare', level: 'C1', pos: ['adjective'], storyCount: 0, ru: null },
    ]);
    const detail = wordDetailSchema.parse((await server.inject('/api/words/spot')).json());
    expect(detail.stories).toEqual([
      {
        id: 'dog-day',
        title: 'Dog Day',
        level: 'B1',
        sentence: 'Maya spotted a dog.',
        highlight: 'spotted',
        ru: 'заметила',
      },
    ]);
  });

  it('lists grammar items with story counts and examples', async () => {
    const server = await setup();
    const list = grammarListResponseSchema.parse((await server.inject('/api/grammar')).json());
    expect(list.items.map((i) => [i.code, i.storyCount])).toEqual([
      ['PAST_PROG', 1],
      ['PASSIVE', 0],
    ]);
    const detail = grammarDetailSchema.parse(
      (await server.inject('/api/grammar/PAST_PROG')).json(),
    );
    expect(detail.stories[0]).toMatchObject({
      id: 'dog-day',
      sentence: 'The dogs were running.',
      highlight: 'were running',
    });
    expect((await server.inject('/api/grammar/NOPE')).statusCode).toBe(404);
  });
});
