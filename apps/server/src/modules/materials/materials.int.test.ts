import { modelStoryResponseSchema, sessionSchema, type ModelStory } from '@engt/shared';
import { afterEach, describe, expect, it } from 'vitest';
import type { App } from '../../app.js';
import { MockLlmTransport } from '../../providers/llm/index.js';
import { buildTestApp, mockLlm } from '../../test/app.js';
import { useTestDb } from '../../test/db.js';
import { unitFixture } from '../../test/fixtures.js';
import { syncCurriculum } from '../curriculum/sync.js';

const testDb = useTestDb();
let app: App | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

export const storyFixture: ModelStory = {
  title: 'My Weekday Mornings',
  question: "So what's a normal weekday morning like for you?",
  speaker: 'Alex, 29, product designer in San Francisco',
  monologue: [
    { text: 'Honestly, my mornings are pretty simple.', part: 'opening' },
    { text: 'I usually get up around seven.', part: 'detail' },
    { text: 'I hit snooze once or twice, not gonna lie.', part: 'detail' },
    { text: 'I like quiet mornings because my days get crazy.', part: 'reason' },
    { text: 'Like yesterday, I made coffee and just sat on the balcony.', part: 'example' },
    { text: 'It felt really nice and calm.', part: 'feeling' },
    { text: "So yeah, that's pretty much my morning.", part: 'wrap_up' },
  ],
  dialogue: [
    { speaker: 'A', text: 'Are you a morning person?' },
    { speaker: 'B', text: 'Kind of. I get up early, but I need coffee first.' },
    { speaker: 'A', text: 'Ha, same. What do you do after that?' },
    {
      speaker: 'B',
      text: 'I usually grab my bike and ride to work, it takes like twenty minutes.',
    },
  ],
  tips: ['Answer first, then add when and how.', 'Add one small real moment.'],
  chunks: [
    {
      phrase: 'hit snooze',
      meaning: 'press the alarm button to sleep more',
      ru: 'отложить будильник',
    },
    { phrase: 'pretty simple', meaning: 'quite simple', ru: 'довольно простой' },
    { phrase: 'not gonna lie', meaning: 'honestly', ru: 'честно говоря' },
    { phrase: 'pretty much', meaning: 'almost, basically', ru: 'в общем-то' },
  ],
};

async function setup(response: string) {
  const { db } = testDb.client;
  await syncCurriculum(db, [unitFixture()]);
  const transport = new MockLlmTransport().on('model_story', response);
  app = await buildTestApp({ db, llm: mockLlm(transport) });
  const res = await app.inject({
    method: 'POST',
    url: '/api/sessions',
    payload: { mode: 'practice', unitId: 'daily-routine' },
  });
  return { server: app, session: sessionSchema.parse(res.json()), transport };
}

describe('model story', () => {
  it('is generated when a practice session is created and served by the API', async () => {
    const { server, session, transport } = await setup(JSON.stringify(storyFixture));
    await server.materials.drain();
    const res = await server.inject({ url: `/api/sessions/${session.id}/model-story` });
    const body = modelStoryResponseSchema.parse(res.json());
    expect(body.status).toBe('done');
    expect(body.story?.monologue).toHaveLength(7);
    const call = transport.calls.find((c) => c.purpose === 'model_story');
    expect(call?.tier).toBe('main');
    // The session topic is the unit's cue card; the story is a model answer to it.
    expect(call?.messages[0]?.content).toContain(
      'Cue card:\nDescribe a normal weekday in your life.',
    );
    expect(call?.system).toContain('cover every point of the card');
  });

  it('marks the story failed after a retry and lets the session go on', async () => {
    const { server, session, transport } = await setup('not json');
    await server.materials.drain();
    const body = modelStoryResponseSchema.parse(
      (await server.inject({ url: `/api/sessions/${session.id}/model-story` })).json(),
    );
    expect(body).toEqual({ status: 'failed', story: null });
    expect(transport.calls.filter((c) => c.purpose.startsWith('model_story'))).toHaveLength(4);
  });
});
