import { errorResponseSchema, sessionDetailSchema, sessionSchema } from '@engt/shared';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import type { App } from '../../app.js';
import { sessions, unitProgress } from '../../db/schema/index.js';
import { MockSttProvider, type MockSttOptions } from '../../providers/stt/index.js';
import { buildTestApp } from '../../test/app.js';
import { useTestDb } from '../../test/db.js';
import { unitFixture } from '../../test/fixtures.js';
import { TestSocket } from '../../test/ws.js';
import { syncCurriculum } from '../curriculum/sync.js';
import { TranscriptOnlyController } from './controllers/basic.js';
import type { ModeController } from './live-session.js';
import { listUtterances } from './repository.js';

const testDb = useTestDb();
let app: App | undefined;
let client: TestSocket | undefined;

afterEach(async () => {
  await client?.close();
  await app?.close();
  client = undefined;
  app = undefined;
});

async function* words(text: string) {
  for (const word of text.split(' ')) {
    await Promise.resolve();
    yield `${word} `;
  }
}

/** Dialog controller with scripted replies. */
function dialogController(replies: string[]): ModeController {
  let i = 0;
  return {
    hasDialog: true,
    phase: () => 'discussion',
    nextReply: () => words(replies[i++] ?? 'OK.'),
  };
}

async function setup(stt: MockSttOptions, controller?: () => ModeController) {
  const { db } = testDb.client;
  await syncCurriculum(db, [unitFixture(), unitFixture({ id: 'past', order: 2 })]);
  app = await buildTestApp({
    db,
    stt: new MockSttProvider(stt),
    createController: () => Promise.resolve(controller?.() ?? new TranscriptOnlyController()),
  });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const res = await app.inject({
    method: 'POST',
    url: '/api/sessions',
    payload: { mode: 'practice', unitId: 'daily-routine' },
  });
  expect(res.statusCode).toBe(201);
  return { server: app, session: sessionSchema.parse(res.json()) };
}

const audio = Buffer.alloc(3200);

describe('sessions REST', () => {
  it('creates, reads and ends a session', async () => {
    const { server, session } = await setup({ mode: 'timed', events: [] });
    expect(session).toMatchObject({ mode: 'practice', status: 'active', effectiveMaxL3: 5 });

    const get = await server.inject({ method: 'GET', url: `/api/sessions/${session.id}` });
    expect(sessionDetailSchema.parse(get.json()).utterances).toEqual([]);

    const end = await server.inject({ method: 'POST', url: `/api/sessions/${session.id}/end` });
    expect(sessionSchema.parse(end.json()).status).toBe('ended');
  });

  it('rejects locked and unknown units', async () => {
    const { server } = await setup({ mode: 'timed', events: [] });
    const locked = await server.inject({
      method: 'POST',
      url: '/api/sessions',
      payload: { mode: 'practice', unitId: 'past' },
    });
    expect(locked.statusCode).toBe(400);
    const unknown = await server.inject({
      method: 'POST',
      url: '/api/sessions',
      payload: { mode: 'practice', unitId: 'nope' },
    });
    expect(errorResponseSchema.parse(unknown.json()).error.code).toBe('NOT_FOUND');
  });

  it('allows practice on a completed unit', async () => {
    const { server } = await setup({ mode: 'timed', events: [] });
    await testDb.client.db
      .update(unitProgress)
      .set({ status: 'completed' })
      .where(eq(unitProgress.unitId, 'daily-routine'));
    const res = await server.inject({
      method: 'POST',
      url: '/api/sessions',
      payload: { mode: 'practice', unitId: 'daily-routine' },
    });
    expect(res.statusCode).toBe(201);
  });
});

describe('session gateway (WebSocket)', () => {
  it('streams audio to STT, stores final user utterances and emits events in order', async () => {
    const { server, session } = await setup({
      mode: 'timed',
      events: [
        { at: 50, type: 'interim', text: 'I usually' },
        { at: 120, type: 'final', text: 'I usually get up at seven.', startMs: 0, endMs: 1500 },
        { at: 160, type: 'final', text: 'Then I have coffee.', startMs: 1600, endMs: 2600 },
        { at: 200, type: 'utterance_end' },
      ],
    });
    client = await TestSocket.connect(server, session.id);
    await client.waitFor('ready');
    client.send({ type: 'start' });
    client.sendAudio(audio);
    const end = await client.waitFor('utterance_end');
    expect(end.text).toBe('I usually get up at seven. Then I have coffee.');

    const types = client.types().filter((t) => t !== 'turn_state');
    expect(types).toEqual([
      'ready',
      'transcript_interim',
      'transcript_final',
      'transcript_final',
      'utterance_end',
    ]);

    const rows = await listUtterances(testDb.client.db, session.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ speaker: 'user', turnIndex: 0, startMs: 0, endMs: 2600 });
    expect(rows[0]?.words?.length).toBeGreaterThan(0);
  });

  it('streams AI replies as text and follows the turn states', async () => {
    const { server, session } = await setup(
      {
        mode: 'timed',
        events: [
          // Well after the opening reply finished, so the user turn is reached first.
          { at: 600, type: 'final', text: 'I get up at seven.' },
          { at: 650, type: 'utterance_end' },
        ],
      },
      () => dialogController(['Hi! What time do you get up?', 'Nice. Why so early?']),
    );
    client = await TestSocket.connect(server, session.id);
    client.send({ type: 'start' });
    const first = await client.waitFor('ai_reply_done');
    expect(first.text).toBe('Hi! What time do you get up?');
    expect(first.turnIndex).toBe(0);

    const second = await client.waitFor('ai_reply_done', (m) => m.turnIndex === 2);
    expect(second.text).toBe('Nice. Why so early?');

    // The final turn_state follows ai_reply_done; wait for the second idle user turn.
    const socket = client;
    await expect
      .poll(
        () =>
          socket.messages.filter(
            (m) => m.type === 'turn_state' && m.state === 'user_turn' && !m.replyStreaming,
          ).length,
      )
      .toBeGreaterThanOrEqual(2);
    const states = client.messages
      .flatMap((m) => (m.type === 'turn_state' ? [`${m.state}${m.replyStreaming ? '+' : ''}`] : []))
      .filter((s, i, all) => s !== all[i - 1]);
    // `+` = reply still rendering; the user turn starts with the first delta (R-03).
    expect(states).toEqual([
      'ai_replying',
      'user_turn+',
      'user_turn',
      'processing',
      'user_turn+',
      'user_turn',
    ]);

    const rows = await listUtterances(testDb.client.db, session.id);
    expect(rows.map((r) => [r.speaker, r.turnIndex])).toEqual([
      ['ai', 0],
      ['user', 1],
      ['ai', 2],
    ]);
  });

  it('rejects ended sessions and closes STT on end', async () => {
    const stt = { mode: 'timed' as const, events: [] };
    const { server, session } = await setup(stt);
    client = await TestSocket.connect(server, session.id);
    client.send({ type: 'start' });
    await client.waitFor('turn_state');
    await server.inject({ method: 'POST', url: `/api/sessions/${session.id}/end` });
    await client.waitFor('session_ended');
    const [row] = await testDb.client.db.select().from(sessions).where(eq(sessions.id, session.id));
    expect(row?.status).toBe('ended');

    const late = await TestSocket.connect(server, session.id);
    const error = await late.waitFor('error');
    expect(error).toMatchObject({ code: 'SESSION_ENDED', fatal: true });
    await late.close();
  });

  it('reports invalid client messages without closing', async () => {
    const { server, session } = await setup({ mode: 'timed', events: [] });
    client = await TestSocket.connect(server, session.id);
    await client.waitFor('ready');
    client.send({ type: 'nope' });
    const error = await client.waitFor('error');
    expect(error).toMatchObject({ code: 'BAD_MESSAGE', fatal: false });
  });
});
