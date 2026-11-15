import { describe, expect, it } from 'vitest';
import { clientMessageSchema, serverMessageSchema, type ServerMessage } from './ws.js';

describe('client messages', () => {
  it.each([
    { type: 'start' },
    { type: 'stop' },
    { type: 'hint_request' },
    { type: 'speech_start', at: 1200 },
    { type: 'speech_end', at: 3400 },
  ])('accepts %o', (message) => {
    expect(clientMessageSchema.parse(message)).toEqual(message);
  });

  it('rejects unknown types and missing fields', () => {
    expect(clientMessageSchema.safeParse({ type: 'dance' }).success).toBe(false);
    expect(clientMessageSchema.safeParse({ type: 'speech_start' }).success).toBe(false);
    expect(clientMessageSchema.safeParse({ type: 'speech_end', at: -1 }).success).toBe(false);
  });
});

describe('server messages', () => {
  const valid: ServerMessage[] = [
    { type: 'ready', sessionId: 's', mode: 'practice', effectiveMaxL3: 5, l3ManualOnly: false },
    { type: 'transcript_interim', text: 'I usu' },
    { type: 'transcript_final', text: 'I usually', startMs: 0, endMs: 800 },
    { type: 'utterance_end', utteranceId: 'u', text: 'I usually get up at seven.', turnIndex: 2 },
    { type: 'turn_state', state: 'user_turn', phase: 'warmup', replyStreaming: true },
    { type: 'ai_reply_delta', replyId: 'r', text: 'Nice! ' },
    { type: 'ai_reply_done', replyId: 'r', utteranceId: 'u2', text: 'Nice!', turnIndex: 3 },
    {
      type: 'hint',
      hint: { id: 'h', level: 2, text: 'On weekdays I usually...', targetIds: [], turnIndex: 3 },
    },
    { type: 'hint_status', hintId: 'h', status: 'used' },
    {
      type: 'target_hit',
      targetType: 'vocab',
      targetId: 'u:commute:verb',
      correct: true,
      excerpt: 'I commute',
      sessionCorrect: 1,
      sessionTotal: 1,
    },
    { type: 'outline_progress', currentIndex: 1, completed: [0], overlay: 'Then: my commute' },
    { type: 'error', code: 'STT_UNAVAILABLE', message: 'x', fatal: false },
    { type: 'session_ended', sessionId: 's' },
  ];

  it.each(valid.map((m) => [m.type, m] as const))('accepts %s', (_type, message) => {
    expect(serverMessageSchema.parse(message)).toEqual(message);
  });

  it('covers every message type from the plan', () => {
    const types = new Set(valid.map((m) => m.type));
    for (const t of [
      'transcript_interim',
      'transcript_final',
      'utterance_end',
      'turn_state',
      'ai_reply_delta',
      'ai_reply_done',
      'hint',
      'hint_status',
      'target_hit',
      'outline_progress',
      'error',
    ]) {
      expect(types.has(t as ServerMessage['type'])).toBe(true);
    }
  });

  it('rejects an invalid hint level and turn state', () => {
    expect(
      serverMessageSchema.safeParse({
        type: 'hint',
        hint: { id: 'h', level: 4, text: 'x', targetIds: [], turnIndex: 1 },
      }).success,
    ).toBe(false);
    expect(
      serverMessageSchema.safeParse({
        type: 'turn_state',
        state: 'thinking',
        phase: 'free',
        replyStreaming: false,
      }).success,
    ).toBe(false);
  });
});

describe('model story schema', () => {
  it('normalizes sentence roles written in other forms', async () => {
    const { storyPartInputSchema, storyPartSchema } = await import('./model-story.js');
    expect(storyPartInputSchema.parse('Wrap-up')).toBe('wrap_up');
    expect(storyPartInputSchema.parse('wrap up')).toBe('wrap_up');
    expect(storyPartInputSchema.safeParse('intro').success).toBe(false);
    // The API schema stays strict (no transforms).
    expect(storyPartSchema.safeParse('Wrap-up').success).toBe(false);
  });
});
