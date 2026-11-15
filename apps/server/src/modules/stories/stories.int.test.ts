import {
  sessionSchema,
  storyDetailSchema,
  storyListResponseSchema,
  translateResponseSchema,
  type StoryFile,
} from '@engt/shared';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import type { App } from '../../app.js';
import { reviewItems, unitProgress } from '../../db/schema/index.js';
import { MockLlmTransport } from '../../providers/llm/index.js';
import { MockSttProvider } from '../../providers/stt/index.js';
import { buildTestApp, mockLlm } from '../../test/app.js';
import { testConfig } from '../../test/config.js';
import { useTestDb } from '../../test/db.js';
import { unitFixture } from '../../test/fixtures.js';
import { TestSocket } from '../../test/ws.js';
import { syncCurriculum } from '../curriculum/sync.js';
import { buildSessionReport } from '../report/service.js';
import { completionRules } from '../units/routes.js';
import { loadUnitStats } from '../units/repository.js';
import { syncStories } from './sync.js';

const testDb = useTestDb();
let app: App | undefined;
let socket: TestSocket | undefined;

afterEach(async () => {
  await socket?.close();
  await app?.sessionService.drain();
  await app?.close();
  socket = undefined;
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

async function setup(transport = new MockLlmTransport(() => 'OK.')) {
  const { db } = testDb.client;
  // The story's unit is locked: stories can still be read and retold.
  await syncCurriculum(db, [unitFixture(), unitFixture({ id: 'past', order: 2 })]);
  await syncStories(db, [story]);
  app = await buildTestApp({
    db,
    llm: mockLlm(transport),
    stt: new MockSttProvider({
      mode: 'timed',
      events: [
        {
          at: 300,
          type: 'final',
          text: 'Leo burned the lasagna and they ended up ordering pizza.',
        },
        { at: 330, type: 'utterance_end' },
      ],
    }),
  });
  return app;
}

describe('stories', () => {
  it('lists and shows stories with glossary levels', async () => {
    const server = await setup();
    const list = storyListResponseSchema.parse((await server.inject('/api/stories')).json());
    expect(list.stories).toMatchObject([
      { id: 'the-burnt-lasagna', unitTitle: 'My daily routine', retells: 0 },
    ]);
    const detail = storyDetailSchema.parse(
      (await server.inject('/api/stories/the-burnt-lasagna')).json(),
    );
    expect(list.stories[0]?.wordCount).toBeGreaterThan(30);
    expect(detail.glossary.map((g) => g.lemma)).toEqual(['end up', 'smoke alarm']);
    expect(detail.retellPoints).toHaveLength(3);
    expect((await server.inject('/api/stories/nope')).statusCode).toBe(404);
  });

  it('translates in context once and caches it, and adds words to review', async () => {
    const transport = new MockLlmTransport().on(
      'translate',
      JSON.stringify({ lemma: 'Fall Asleep', meaning: 'start sleeping', ru: 'заснуть' }),
    );
    const server = await setup(transport);
    const body = { text: 'asleep', context: 'He set a timer, but he fell asleep on the couch.' };
    for (let i = 0; i < 2; i++) {
      const res = await server.inject({ method: 'POST', url: '/api/translate', payload: body });
      expect(translateResponseSchema.parse(res.json())).toMatchObject({
        lemma: 'fall asleep',
        ru: 'заснуть',
      });
    }
    expect(transport.calls.filter((c) => c.purpose === 'translate')).toHaveLength(1);

    const add = await server.inject({
      method: 'POST',
      url: '/api/review/story-word',
      payload: {
        storyId: story.id,
        lemma: 'fall asleep',
        meaning: 'start sleeping',
        ru: 'заснуть',
        example: body.context,
      },
    });
    expect(add.json()).toEqual({ added: 1, skipped: 0 });
    const cards = await testDb.client.db.select().from(reviewItems);
    expect(cards[0]).toMatchObject({ type: 'word', front: 'fall asleep', sourceSessionId: null });
  });

  it('retells a story: card with its points, no warm-up, report shows story words', async () => {
    const server = await setup(
      new MockLlmTransport(() => 'OK.')
        .on(
          'correction',
          JSON.stringify({ needsFix: false, corrected: '', natural: '', notes: [] }),
        )
        .on('partner_reply', 'Ha, classic Leo! Have you ever burned food?'),
    );
    await server.listen({ port: 0, host: '127.0.0.1' });
    const res = await server.inject({ method: 'POST', url: `/api/stories/${story.id}/retell` });
    expect(res.statusCode).toBe(201);
    const session = sessionSchema.parse(res.json());
    expect(session).toMatchObject({
      unitId: 'past',
      storyId: story.id,
      topic: 'The Burnt Lasagna',
    });

    socket = await TestSocket.connect(server, session.id);
    socket.send({ type: 'start' });
    const opening = await socket.waitFor('ai_reply_done', (m) => m.turnIndex === 0);
    expect(opening.text).toContain('Let\'s see how much you remember of "The Burnt Lasagna"');
    const card = await socket.waitFor('cue_card');
    expect(card).toMatchObject({
      title: 'Retell "The Burnt Lasagna" in your own words.',
      points: story.retell_points,
      prepSeconds: 30,
    });
    socket.send({ type: 'start_monologue' });
    await socket.waitFor('monologue', (m) => m.status === 'progress');
    socket.send({ type: 'end_monologue' });
    await socket.waitFor('ai_reply_done', (m) => m.turnIndex > 0);
    await server.inject({ method: 'POST', url: `/api/sessions/${session.id}/end` });
    await server.sessionService.drain();

    const report = await buildSessionReport(
      testDb.client.db,
      completionRules(testConfig()),
      session.id,
    );
    expect(report?.story).toEqual({
      id: story.id,
      title: story.title,
      words: [
        { lemma: 'end up', used: true },
        { lemma: 'smoke alarm', used: false },
      ],
    });
    // Retellings do not count as unit practice sessions.
    const stats = await loadUnitStats(testDb.client.db, ['past']);
    expect(stats.get('past')?.practiceSessions).toBe(0);
    const list = storyListResponseSchema.parse((await server.inject('/api/stories')).json());
    expect(list.stories[0]?.retells).toBe(1);
    const [progress] = await testDb.client.db
      .select()
      .from(unitProgress)
      .where(eq(unitProgress.unitId, 'past'));
    expect(progress?.status).toBe('locked');
  });
});
