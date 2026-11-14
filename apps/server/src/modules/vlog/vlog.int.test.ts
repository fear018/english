import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  recordingSchema,
  sessionSchema,
  vlogDetailSchema,
  vlogListResponseSchema,
  vlogOutlineResponseSchema,
  type VlogOutline,
} from '@engt/shared';
import { afterEach, describe, expect, it } from 'vitest';
import type { App } from '../../app.js';
import { MockLlmTransport } from '../../providers/llm/index.js';
import { MockSttProvider, type MockSttEvent } from '../../providers/stt/index.js';
import { buildTestApp, mockLlm } from '../../test/app.js';
import { useTestDb } from '../../test/db.js';
import { unitFixture } from '../../test/fixtures.js';
import { TestSocket } from '../../test/ws.js';
import { syncCurriculum } from '../curriculum/sync.js';
import { PREP_DONE_MESSAGE } from '../sessions/controllers/vlog-prep.js';

const testDb = useTestDb();
let app: App | undefined;
const sockets: TestSocket[] = [];

afterEach(async () => {
  await Promise.all(sockets.splice(0).map((s) => s.close()));
  await app?.close();
  app = undefined;
});

const outline: VlogOutline = {
  opening: "Hi everyone, today I'm going to tell you about my busy Monday.",
  points: [
    { text: 'Missed the bus in the morning', phrases: ['I was running when the bus left.'] },
    { text: 'Big meeting with my new client', phrases: ['The meeting went really well.'] },
    { text: 'Cooking dinner with my sister', phrases: ['We cooked pasta together.'] },
  ],
  closing: 'That was my Monday, thanks for watching and see you next time.',
};

async function setup(sttEvents: MockSttEvent[], settings: Record<string, string> = {}) {
  const { db } = testDb.client;
  await syncCurriculum(db, [unitFixture()]);
  const transport = new MockLlmTransport()
    .on('vlog_prep', 'Nice! What happened next?')
    .on('vlog_outline', JSON.stringify(outline))
    .on('arc_classify', JSON.stringify({ index: -1 }))
    .on(
      'session_analysis',
      JSON.stringify({ errors: [], rewrites: [], newVocab: [], cleanedTranscript: 'Clean text.' }),
    );
  app = await buildTestApp(
    {
      db,
      llm: mockLlm(transport),
      stt: new MockSttProvider({ mode: 'timed', events: sttEvents }),
      mediaDir: await mkdtemp(join(tmpdir(), 'engt-media-')),
    },
    settings,
  );
  await app.listen({ port: 0, host: '127.0.0.1' });
  return app;
}

async function createSession(server: App, body: object) {
  const res = await server.inject({ method: 'POST', url: '/api/sessions', payload: body });
  expect(res.statusCode).toBe(201);
  return sessionSchema.parse(res.json());
}

function answers(count: number): MockSttEvent[] {
  return Array.from({ length: count }, (_, i) => [
    { at: 200 + i * 300, type: 'final' as const, text: `Answer number ${i + 1} about my day.` },
    { at: 230 + i * 300, type: 'utterance_end' as const },
  ]).flat();
}

describe('vlog prep (T-43) and outline (T-44)', () => {
  it('asks questions, closes after 5 answers, then generates and edits the outline', async () => {
    const server = await setup(answers(6));
    const prep = await createSession(server, { mode: 'vlog_prep', unitId: 'daily-routine' });
    const socket = await TestSocket.connect(server, prep.id);
    sockets.push(socket);
    socket.send({ type: 'start' });
    const first = await socket.waitFor('ai_reply_done', (m) => m.turnIndex === 0);
    expect(first.text).toContain('collect ideas for your vlog');
    const done = await socket.waitFor('ai_reply_done', (m) => m.text === PREP_DONE_MESSAGE, 8000);
    expect(done.turnIndex).toBe(10);
    await new Promise((r) => setTimeout(r, 600));
    const aiReplies = socket.messages.filter((m) => m.type === 'ai_reply_done');
    expect(aiReplies).toHaveLength(6); // opening + 4 questions + closing, none after the 6th answer
    expect(socket.messages.filter((m) => m.type === 'hint')).toHaveLength(0);

    const gen = await server.inject({ method: 'POST', url: `/api/vlog/${prep.id}/outline` });
    expect(vlogOutlineResponseSchema.parse(gen.json()).outline).toEqual(outline);

    const edited = { ...outline, closing: 'Bye, see you soon!' };
    const put = await server.inject({
      method: 'PUT',
      url: `/api/vlog/${prep.id}/outline`,
      payload: edited,
    });
    expect(put.statusCode).toBe(200);
    const get = await server.inject({ url: `/api/vlog/${prep.id}/outline` });
    expect(vlogOutlineResponseSchema.parse(get.json()).outline?.closing).toBe('Bye, see you soon!');
  });
});

describe('vlog recording (T-45..T-49)', () => {
  it('records chunks, serves ranges, tracks the story arc and exports', async () => {
    const server = await setup(
      [
        {
          at: 200,
          type: 'final',
          text: "Hi everyone! Today I'm going to tell you about my Monday.",
          startMs: 0,
          endMs: 3000,
        },
        { at: 230, type: 'utterance_end' },
        {
          at: 400,
          type: 'final',
          text: 'In the morning I missed the bus because I was running late.',
          startMs: 3500,
          endMs: 7000,
        },
        { at: 430, type: 'utterance_end' },
      ],
      { VLOG_PAUSE_MS: '300' },
    );
    const prep = await createSession(server, { mode: 'vlog_prep', unitId: 'daily-routine' });
    await server.inject({
      method: 'PUT',
      url: `/api/vlog/${prep.id}/outline`,
      payload: outline,
    });
    const record = await createSession(server, {
      mode: 'vlog_record',
      unitId: 'daily-routine',
      prepSessionId: prep.id,
    });

    // Recording upload in chunks.
    const created = recordingSchema.parse(
      (
        await server.inject({
          method: 'POST',
          url: '/api/recordings',
          payload: { sessionId: record.id, mime: 'video/webm;codecs=vp8,opus' },
        })
      ).json(),
    );
    for (const part of ['hello ', 'video ', 'bytes']) {
      const res = await server.inject({
        method: 'PUT',
        url: `/api/recordings/${created.id}/chunks`,
        headers: { 'content-type': 'video/webm' },
        payload: Buffer.from(part),
      });
      expect(res.statusCode).toBe(200);
    }
    const complete = await server.inject({
      method: 'POST',
      url: `/api/recordings/${created.id}/complete`,
      payload: { durationMs: 7000 },
    });
    expect(recordingSchema.parse(complete.json())).toMatchObject({
      status: 'complete',
      sizeBytes: 17,
    });

    const full = await server.inject({ url: created.url });
    expect(full.body).toBe('hello video bytes');
    const partial = await server.inject({ url: created.url, headers: { range: 'bytes=6-10' } });
    expect(partial.statusCode).toBe(206);
    expect(partial.body).toBe('video');
    expect(partial.headers['content-range']).toBe('bytes 6-10/17');

    // Live arc tracking and pause overlay.
    const socket = await TestSocket.connect(server, record.id);
    sockets.push(socket);
    socket.send({ type: 'start' });
    const opening = await socket.waitFor('outline_progress');
    expect(opening.currentIndex).toBe(-1);
    expect(opening.overlay).toContain('Start');
    await socket.waitFor('outline_progress', (m) => m.currentIndex === 1, 4000);
    socket.send({ type: 'speech_end', at: 1000 });
    const pause = await socket.waitFor(
      'outline_progress',
      (m) => (m.overlay ?? '').startsWith('Next:'),
      4000,
    );
    expect(pause.overlay).toBe('Next: Big meeting with my new client');
    expect(socket.messages.filter((m) => m.type === 'ai_reply_done')).toHaveLength(0);

    await server.inject({ method: 'POST', url: `/api/sessions/${record.id}/end` });
    await server.sessionService.drain();

    const srt = await server.inject({ url: `/api/sessions/${record.id}/export.srt` });
    expect(srt.body).toContain('00:00:00,000 -->');
    expect(srt.body).toContain('Hi everyone!');
    const md = await server.inject({ url: `/api/sessions/${record.id}/export.md` });
    expect(md.body).toContain('Clean text.');

    const list = vlogListResponseSchema.parse((await server.inject({ url: '/api/vlogs' })).json());
    expect(list.vlogs).toHaveLength(1);
    expect(list.vlogs[0]).toMatchObject({
      analysisStatus: 'done',
      recording: { status: 'complete' },
    });
    const detail = vlogDetailSchema.parse(
      (await server.inject({ url: `/api/vlogs/${record.id}` })).json(),
    );
    expect(detail.outline?.points).toHaveLength(3);
  });
});
