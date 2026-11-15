import { sessionSchema } from '@engt/shared';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import type { App } from '../../../app.js';
import {
  hints,
  sessions,
  settings as settingsTable,
  targetUsages,
} from '../../../db/schema/index.js';
import { MockLlmTransport } from '../../../providers/llm/index.js';
import { MockSttProvider, type MockSttEvent } from '../../../providers/stt/index.js';
import { buildTestApp, mockLlm } from '../../../test/app.js';
import { useTestDb } from '../../../test/db.js';
import { unitFixture } from '../../../test/fixtures.js';
import { TestSocket } from '../../../test/ws.js';
import { syncCurriculum } from '../../curriculum/sync.js';
import { listUtterances } from '../repository.js';

const testDb = useTestDb();
let app: App | undefined;
let client: TestSocket | undefined;

afterEach(async () => {
  await client?.close();
  await app?.close();
  client = undefined;
  app = undefined;
});

function llmScript() {
  return new MockLlmTransport(() => 'OK.')
    .on('correction', JSON.stringify({ needsFix: false, corrected: '', natural: '', notes: [] }))
    .on('partner_reply', 'Nice. What do you usually do in the evening?')
    .on(
      'grammar_detection',
      JSON.stringify({
        usages: [{ target: 'present-simple', correct: true, excerpt: 'I get up at seven' }],
      }),
    )
    .on('hint', (req) =>
      JSON.stringify({
        level: 1,
        text: req.system.includes('Level 1') ? 'evening gym' : 'In the evening I...',
        targetIds: [],
      }),
    )
    .on('rolling_summary', 'Summary.')
    .on(
      'word_bank',
      JSON.stringify({
        phrases: ['pretty hectic', 'got a lot done', 'kind of tired', 'ran some errands'],
      }),
    );
}

/** One user utterance per entry, spaced so each turn completes. */
function utterances(texts: string[], startAt = 150, gap = 400): MockSttEvent[] {
  return texts.flatMap((text, i) => {
    const at = startAt + i * gap;
    return [
      { at, type: 'final' as const, text },
      { at: at + 30, type: 'utterance_end' as const },
    ];
  });
}

async function setup(
  sttEvents: MockSttEvent[],
  transport = llmScript(),
  settings?: { hintSilenceMs: number },
  configOverrides: Record<string, string> = {},
) {
  const { db } = testDb.client;
  await syncCurriculum(db, [unitFixture()]);
  if (settings) {
    await db.update(settingsTable).set({ hintSilenceMs: settings.hintSilenceMs });
  }
  app = await buildTestApp(
    {
      db,
      llm: mockLlm(transport),
      stt: new MockSttProvider({ mode: 'timed', events: sttEvents }),
    },
    configOverrides,
  );
  await app.listen({ port: 0, host: '127.0.0.1' });
  const res = await app.inject({
    method: 'POST',
    url: '/api/sessions',
    payload: { mode: 'practice', unitId: 'daily-routine' },
  });
  const session = sessionSchema.parse(res.json());
  client = await TestSocket.connect(app, session.id);
  client.send({ type: 'start' });
  return { server: app, session, socket: client, transport };
}

describe('practice session', () => {
  it('runs the warm-up: opening prompt, then feedback + next prompt (T-27)', async () => {
    const { session, socket } = await setup(
      utterances(['I usually get up at seven and have a quick breakfast.']),
    );
    const opening = await socket.waitFor('ai_reply_done', (m) => m.turnIndex === 0);
    expect(opening.text).toContain('Quick warm-up');
    expect(opening.text).toContain('So, what time do you usually get up?');

    const second = await socket.waitFor('ai_reply_done', (m) => m.turnIndex === 2);
    expect(second.text).toBe('Nice! How often do you cook?');
    const phases = socket.messages.flatMap((m) => (m.type === 'turn_state' ? [m.phase] : []));
    expect(new Set(phases)).toEqual(new Set(['warmup']));

    const rows = await listUtterances(testDb.client.db, session.id);
    expect(rows.map((r) => r.speaker)).toEqual(['ai', 'user', 'ai']);
  });

  it('runs Part 1 → Part 2 (cue card, talk without replies) → Part 3 discussion', async () => {
    const { session, socket, transport } = await setup([
      ...utterances(
        [
          'I get up at seven and have a quick breakfast at home.',
          'I cook about twice a week, usually on the weekend.',
        ],
        150,
        400,
      ),
      { at: 2000, type: 'final', text: 'So I get up at seven and I take the bus to work.' },
      { at: 2030, type: 'utterance_end' },
      { at: 2400, type: 'final', text: 'In the evening I usually cook and watch a show.' },
      { at: 2430, type: 'utterance_end' },
    ]);
    const transition = await socket.waitFor('ai_reply_done', (m) => m.turnIndex === 4);
    expect(transition.text).toContain("Okay, that's the warm-up!");
    const card = await socket.waitFor('cue_card');
    expect(card).toMatchObject({
      title: 'Describe a normal weekday in your life.',
      prepSeconds: 60,
      speakSeconds: 120,
    });
    socket.send({ type: 'start_monologue' });
    await socket.waitFor('monologue', (m) => m.status === 'started');
    const progress = await socket.waitFor(
      'monologue',
      (m) => m.status === 'progress' && m.covered.length === 3,
    );
    expect(progress.words).toBeGreaterThan(15);
    socket.send({ type: 'end_monologue' });
    const done = await socket.waitFor('monologue', (m) => m.status === 'done');
    expect(done.covered).toEqual([0, 1, 2]);

    const reaction = await socket.waitFor('ai_reply_done', (m) => m.turnIndex > 4);
    expect(reaction.text).toBe('Nice. What do you usually do in the evening?');
    const partner = transport.calls.filter((c) => c.purpose === 'partner_reply').at(-1);
    expect(partner?.system).toContain('like IELTS Speaking Part 3');
    expect(partner?.system).toContain('just finished their Part 2 talk');
    expect(partner?.system).toContain('Why are some people morning people?');
    expect(socket.messages.filter((m) => m.type === 'turn_state').at(-1)).toMatchObject({
      phase: 'discussion',
    });
    // The talk gets no AI replies and no corrections.
    expect(transport.calls.filter((c) => c.purpose === 'correction')).toHaveLength(2);
    const rows = await listUtterances(testDb.client.db, session.id);
    expect(rows.map((r) => `${r.speaker}:${r.phase}`)).toEqual([
      'ai:warmup',
      'user:warmup',
      'ai:warmup',
      'user:warmup',
      'ai:cue_card',
      'user:monologue',
      'user:monologue',
      'ai:discussion',
    ]);
  });

  it('starts the talk after the prep time, nudges on pauses and ends on long silence', async () => {
    const { socket } = await setup(
      utterances(
        [
          'I get up at seven and have a quick breakfast at home.',
          'I cook about twice a week, usually on the weekend.',
        ],
        150,
        400,
      ),
      llmScript(),
      undefined,
      { MONOLOGUE_PREP_SECONDS: '0', MONOLOGUE_NUDGE_MS: '200', MONOLOGUE_MIN_SECONDS: '0' },
    );
    await socket.waitFor('cue_card');
    await socket.waitFor('monologue', (m) => m.status === 'started');
    const nudge = await socket.waitFor('monologue', (m) => m.status === 'nudge');
    expect(nudge.text).toBe('Maybe talk about what time you get up.');
    await socket.waitFor('monologue', (m) => m.status === 'done');
    const reaction = await socket.waitFor('ai_reply_done', (m) => m.turnIndex > 4);
    expect(reaction.text).toBe('Nice. What do you usually do in the evening?');
  });

  it('tracks vocab and grammar targets live (T-34, T-35)', async () => {
    const { session, socket } = await setup(
      utterances(['Every day I get up at seven and commute by bus.']),
    );
    await socket.waitFor('target_hit', (m) => m.targetType === 'grammar');
    const hits = socket.messages.filter((m) => m.type === 'target_hit');
    expect(hits.map((h) => (h.type === 'target_hit' ? h.targetId : ''))).toEqual(
      expect.arrayContaining([
        'daily-routine:commute:verb',
        'daily-routine:get_up:phrasal_verb',
        'daily-routine:present-simple',
      ]),
    );
    const rows = await testDb.client.db
      .select()
      .from(targetUsages)
      .where(eq(targetUsages.sessionId, session.id));
    expect(rows).toHaveLength(3);
  });

  it('shows hints on request, escalates and resolves them on the next utterance (T-30..T-32)', async () => {
    const { session, socket } = await setup(utterances(['In the evening I go to the gym.'], 1500));
    await socket.waitFor('ai_reply_done');
    await socket.waitFor('turn_state', (m) => m.state === 'user_turn' && !m.replyStreaming);
    socket.send({ type: 'hint_request' });
    const first = await socket.waitFor('hint');
    expect(first.hint.level).toBe(1);
    socket.send({ type: 'hint_request' });
    const second = await socket.waitFor('hint', (m) => m.hint.id !== first.hint.id);
    expect(second.hint.level).toBe(2);

    const statuses = await Promise.all([
      socket.waitFor('hint_status', (m) => m.hintId === first.hint.id, 5000),
      socket.waitFor('hint_status', (m) => m.hintId === second.hint.id, 5000),
    ]);
    expect(statuses.map((s) => s.status)).toEqual(['used', 'used']);
    const rows = await testDb.client.db.select().from(hints).where(eq(hints.sessionId, session.id));
    expect(rows.map((r) => r.status).sort()).toEqual(['used', 'used']);
  });

  it('shows a hint after silence (R-10)', async () => {
    const { socket } = await setup([], llmScript(), { hintSilenceMs: 1000 });
    await socket.waitFor('ai_reply_done');
    const hint = await socket.waitFor('hint', () => true, 4000);
    expect(hint.hint.level).toBe(1);
    const [row] = await testDb.client.db.select().from(hints);
    expect(row?.trigger).toBe('silence');
  });

  it('calls the model with purposes and ends cleanly', async () => {
    const { server, session, socket, transport } = await setup(
      utterances(['I get up at seven and have a quick breakfast at home.']),
    );
    await socket.waitFor('ai_reply_done', (m) => m.turnIndex === 2);
    await server.inject({ method: 'POST', url: `/api/sessions/${session.id}/end` });
    await socket.waitFor('session_ended');
    expect(transport.calls.map((c) => c.purpose)).toEqual(
      expect.arrayContaining(['correction', 'grammar_detection']),
    );
    expect(transport.calls.every((c) => c.sessionId === session.id)).toBe(true);
    const [row] = await testDb.client.db.select().from(sessions).where(eq(sessions.id, session.id));
    expect(row?.status).toBe('ended');
  });

  it('asks to say more after a short warm-up answer, once (speaking more)', async () => {
    const { socket } = await setup(
      utterances(['Seven.', 'Seven because my bus leaves at eight.'], 150, 500),
    );
    const followUp = await socket.waitFor('ai_reply_done', (m) => m.turnIndex === 2);
    expect(followUp.text).toContain("why's that");
    const next = await socket.waitFor('ai_reply_done', (m) => m.turnIndex === 4);
    expect(next.text).toContain('How often do you cook?');
  });

  it('sends a word bank for each question and marks the phrases used', async () => {
    const { socket } = await setup(
      utterances(['Honestly it was pretty hectic, but I got a lot done today.'], 1200),
    );
    const bank = await socket.waitFor('word_bank');
    expect(bank.phrases).toEqual([
      'pretty hectic',
      'got a lot done',
      'kind of tired',
      'ran some errands',
    ]);
    const status = await socket.waitFor('word_bank_status', () => true, 5000);
    expect(status.used).toEqual(['pretty hectic', 'got a lot done']);
  });

  describe('fix and repeat', () => {
    const fix = JSON.stringify({
      needsFix: true,
      corrected: 'Yesterday I went to the shop and bought some bread.',
      natural: 'I went to the store yesterday and grabbed some bread.',
      notes: ['went, not go'],
    });

    it('shows the correction, waits for the repetition, then continues', async () => {
      const transport = llmScript().on('correction', fix);
      const { socket } = await setup(
        utterances(
          [
            'Yesterday I go to the shop and buyed some bread.',
            'Yesterday I went to the shop and bought some bread.',
          ],
          150,
          600,
        ),
        transport,
      );
      const correction = await socket.waitFor('correction');
      expect(correction).toMatchObject({
        original: 'Yesterday I go to the shop and buyed some bread.',
        corrected: 'Yesterday I went to the shop and bought some bread.',
        mode: 'repeat',
      });
      const done = await socket.waitFor('correction_status', (m) => m.status === 'done', 5000);
      expect(done.id).toBe(correction.id);
      const reply = await socket.waitFor('ai_reply_done', (m) => m.turnIndex > 0, 5000);
      expect(reply.text).toBe("That's it! How often do you cook?");
      // No AI reply between the wrong answer and the repetition.
      const replies = socket.messages.filter((m) => m.type === 'ai_reply_done');
      expect(replies).toHaveLength(2);
    });

    it('moves on after two failed repetitions', async () => {
      const transport = llmScript().on('correction', fix);
      const { socket } = await setup(
        utterances(
          [
            'Yesterday I go to the shop and buyed some bread.',
            'I like coffee a lot.',
            'Pizza is great.',
          ],
          150,
          600,
        ),
        transport,
      );
      await socket.waitFor('correction_status', (m) => m.status === 'try_again', 5000);
      await socket.waitFor('correction_status', (m) => m.status === 'skipped', 5000);
      const reply = await socket.waitFor('ai_reply_done', (m) => m.turnIndex > 0, 5000);
      expect(reply.text).toContain('keep going');
    });

    it('continues when the learner skips', async () => {
      const transport = llmScript().on('correction', fix);
      const { socket } = await setup(
        utterances(['Yesterday I go to the shop and buyed some bread.']),
        transport,
      );
      await socket.waitFor('correction_status', (m) => m.status === 'waiting', 5000);
      socket.send({ type: 'skip_correction' });
      await socket.waitFor('correction_status', (m) => m.status === 'skipped', 5000);
      const reply = await socket.waitFor('ai_reply_done', (m) => m.turnIndex > 0, 5000);
      expect(reply.text).toContain('How often do you cook?');
    });
  });
});
