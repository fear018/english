import {
  storyDetailSchema,
  storyListResponseSchema,
  type StoryFile,
  type StoryTranslation,
} from '@engt/shared';
import { afterEach, describe, expect, it } from 'vitest';
import type { App } from '../../app.js';
import { buildTestApp } from '../../test/app.js';
import { useTestDb } from '../../test/db.js';
import { unitFixture } from '../../test/fixtures.js';
import { syncCurriculum } from '../curriculum/sync.js';
import { syncStories } from './sync.js';

const testDb = useTestDb();
let app: App | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

const story: StoryFile = {
  id: 'the-burnt-lasagna',
  order: 1,
  title: 'The Burnt Lasagna',
  level: 'B1',
  unit_id: 'past',
  summary: 'Leo tries to cook for a party and burns dinner.',
  paragraphs: [
    "Leo wanted to make lasagna for Maya's birthday.",
    'He set a timer, but he fell asleep on the couch.',
    'The smoke alarm woke everyone up, so they ended up ordering pizza.',
  ],
  glossary: [
    { text: 'ended up', lemma: 'end up', meaning: 'finally did', ru: 'в итоге' },
    {
      text: 'smoke alarm',
      lemma: 'smoke alarm',
      meaning: 'a fire warning device',
      ru: 'датчик дыма',
    },
  ],
  retell_points: ['Leo cooks for the party', 'he falls asleep', 'they order pizza'],
  questions: ['Have you ever burned food?', 'Do you like cooking for friends?'],
};

async function setup() {
  const { db } = testDb.client;
  await syncCurriculum(db, [
    unitFixture(),
    unitFixture({ id: 'past', order: 2, title: 'The past' }),
  ]);
  await syncStories(db, [story]);
  app = await buildTestApp({ db });
  return app;
}

describe('stories', () => {
  it('lists and shows stories with glossary levels and the reader translation', async () => {
    const server = await setup();
    const list = storyListResponseSchema.parse((await server.inject('/api/stories')).json());
    expect(list.stories).toMatchObject([
      { id: 'the-burnt-lasagna', unitTitle: 'The past', unitOrder: 2, readAt: null },
    ]);
    const detail = storyDetailSchema.parse(
      (await server.inject('/api/stories/the-burnt-lasagna')).json(),
    );
    expect(list.stories[0]?.wordCount).toBeGreaterThan(30);
    expect(detail.glossary.map((g) => g.lemma)).toEqual(['end up', 'smoke alarm']);
    expect(detail.translation).toBeNull();

    const translation: StoryTranslation = story.paragraphs.map((text) => [
      { text, ru: 'Перевод.', words: { leo: 'Лео' }, phrases: [] },
    ]);
    await syncStories(testDb.client.db, [story], new Map([[story.id, translation]]));
    const translated = storyDetailSchema.parse(
      (await server.inject('/api/stories/the-burnt-lasagna')).json(),
    );
    expect(translated.translation).toEqual(translation);
    expect((await server.inject('/api/stories/nope')).statusCode).toBe(404);
  });

  it('marks a story as read and unread', async () => {
    const server = await setup();
    const mark = (read: boolean) =>
      server.inject({ method: 'PUT', url: `/api/stories/${story.id}/read`, payload: { read } });
    const readAt = async () =>
      storyListResponseSchema.parse((await server.inject('/api/stories')).json()).stories[0]
        ?.readAt;

    expect((await mark(true)).statusCode).toBe(204);
    expect(await readAt()).toEqual(expect.any(String));
    expect((await mark(true)).statusCode).toBe(204);
    expect((await mark(false)).statusCode).toBe(204);
    expect(await readAt()).toBeNull();
    const missing = await server.inject({
      method: 'PUT',
      url: '/api/stories/nope/read',
      payload: { read: true },
    });
    expect(missing.statusCode).toBe(404);
  });
});
