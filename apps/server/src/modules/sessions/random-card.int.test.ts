import { sessionSchema } from '@engt/shared';
import { afterEach, describe, expect, it } from 'vitest';
import type { App } from '../../app.js';
import { buildTestApp } from '../../test/app.js';
import { useTestDb } from '../../test/db.js';
import { unitFixture } from '../../test/fixtures.js';
import { syncCurriculum } from '../curriculum/sync.js';

const testDb = useTestDb();
let app: App | undefined;

afterEach(async () => {
  await app?.sessionService.drain();
  await app?.close();
  app = undefined;
});

const card = (title: string) => ({
  title,
  points: ['where it is', 'what you do there'],
  closing: 'and explain why you like it.',
});

describe('random card mode', () => {
  it('picks cards from unlocked units only and avoids recent ones', async () => {
    const { db } = testDb.client;
    await syncCurriculum(db, [
      unitFixture({ cue_cards: [card('Describe a park.'), card('Describe a café.')] }),
      unitFixture({ id: 'locked-unit', order: 2, cue_cards: [card('Describe a locked thing.')] }),
    ]);
    app = await buildTestApp({ db });

    const topics: string[] = [];
    for (let i = 0; i < 2; i++) {
      const res = await app.inject({ method: 'POST', url: '/api/sessions/random-card' });
      expect(res.statusCode).toBe(201);
      const session = sessionSchema.parse(res.json());
      expect(session).toMatchObject({ mode: 'practice', unitId: 'daily-routine' });
      topics.push(session.topic ?? '');
    }
    expect(topics.sort()).toEqual(['Describe a café.', 'Describe a park.']);
  });
});
