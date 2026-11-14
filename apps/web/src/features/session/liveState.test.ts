import type { ServerMessage } from '@engt/shared';
import { describe, expect, it } from 'vitest';
import {
  activeHint,
  applyServerMessage,
  initialLiveState,
  pendingUserText,
  type LiveState,
} from './liveState';

function reduce(messages: ServerMessage[], from: LiveState = initialLiveState): LiveState {
  return messages.reduce(applyServerMessage, from);
}

describe('applyServerMessage', () => {
  it('builds the in-progress utterance from finals and interim, then commits it', () => {
    let state = reduce([
      { type: 'transcript_interim', text: 'I usu' },
      { type: 'transcript_final', text: 'I usually get up', startMs: 0, endMs: 1 },
      { type: 'transcript_interim', text: 'at seven' },
    ]);
    expect(pendingUserText(state)).toBe('I usually get up at seven');
    state = reduce(
      [
        {
          type: 'utterance_end',
          utteranceId: 'u1',
          text: 'I usually get up at seven.',
          turnIndex: 1,
        },
      ],
      state,
    );
    expect(pendingUserText(state)).toBe('');
    expect(state.entries).toEqual([
      { id: 'u1', speaker: 'user', text: 'I usually get up at seven.', turnIndex: 1 },
    ]);
  });

  it('accumulates AI reply deltas and commits on done', () => {
    let state = reduce([
      { type: 'ai_reply_delta', replyId: 'r', text: 'Nice! ' },
      { type: 'ai_reply_delta', replyId: 'r', text: 'Why?' },
    ]);
    expect(state.streamingReply).toEqual({ id: 'r', text: 'Nice! Why?' });
    state = reduce(
      [
        {
          type: 'ai_reply_done',
          replyId: 'r',
          utteranceId: 'a1',
          text: 'Nice! Why?',
          turnIndex: 2,
        },
      ],
      state,
    );
    expect(state.streamingReply).toBeNull();
    expect(state.entries.at(-1)).toMatchObject({ speaker: 'ai', text: 'Nice! Why?' });
  });

  it('tracks the active hint and its status', () => {
    let state = reduce([
      { type: 'hint', hint: { id: 'h1', level: 1, text: 'gym', targetIds: [], turnIndex: 3 } },
    ]);
    expect(activeHint(state)?.id).toBe('h1');
    state = reduce([{ type: 'hint_status', hintId: 'h1', status: 'used' }], state);
    expect(activeHint(state)).toBeNull();
    expect(state.hintStatuses.h1).toBe('used');
  });

  it('records target tallies and turn state', () => {
    const state = reduce([
      {
        type: 'target_hit',
        targetType: 'grammar',
        targetId: 'g',
        correct: true,
        excerpt: 'I get up',
        sessionCorrect: 2,
        sessionTotal: 3,
      },
      { type: 'turn_state', state: 'user_turn', phase: 'warmup', replyStreaming: true },
    ]);
    expect(state.targets.g).toEqual({ correct: 2, total: 3 });
    expect(state).toMatchObject({ turnState: 'user_turn', phase: 'warmup', replyStreaming: true });
  });

  it('keeps the previous overlay line when the update has none', () => {
    const state = reduce([
      { type: 'outline_progress', currentIndex: 0, completed: [], overlay: 'Opening' },
      { type: 'outline_progress', currentIndex: 1, completed: [0], overlay: null },
    ]);
    expect(state.outline).toEqual({ currentIndex: 1, completed: [0], overlay: 'Opening' });
  });

  it('marks the session ended and stores errors', () => {
    const state = reduce([
      { type: 'error', code: 'STT_ERROR', message: 'x', fatal: false },
      { type: 'session_ended', sessionId: 's' },
    ]);
    expect(state.error?.code).toBe('STT_ERROR');
    expect(state.ended).toBe(true);
  });
});
