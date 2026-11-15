import type { ServerMessage } from '@engt/shared';
import { describe, expect, it } from 'vitest';
import {
  activeHint,
  awaitingRepeat,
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

  it('keeps the word bank and marks used phrases for the same turn only', () => {
    let state = reduce([
      { type: 'word_bank', turnIndex: 4, phrases: ['pretty hectic', 'got a lot done'] },
      { type: 'word_bank_status', turnIndex: 4, used: ['pretty hectic'] },
      { type: 'word_bank_status', turnIndex: 2, used: ['got a lot done'] },
    ]);
    expect(state.wordBank).toEqual({
      turnIndex: 4,
      phrases: ['pretty hectic', 'got a lot done'],
      used: ['pretty hectic'],
    });
    state = reduce([{ type: 'word_bank', turnIndex: 6, phrases: ['kind of tired'] }], state);
    expect(state.wordBank?.used).toEqual([]);
  });

  it('records the word count of each finished answer', () => {
    const state = reduce([
      { type: 'utterance_end', utteranceId: 'a', text: 'Um, good.', turnIndex: 1 },
      {
        type: 'utterance_end',
        utteranceId: 'b',
        text: 'It was pretty hectic, I got a lot done.',
        turnIndex: 3,
      },
    ]);
    expect(state.answerWords).toEqual([1, 9]);
  });

  it('tracks a correction until it is repeated', () => {
    let state = reduce([
      {
        type: 'correction',
        id: 'c1',
        turnIndex: 3,
        original: 'she go to work',
        corrected: 'She goes to work.',
        natural: 'She heads to work.',
        notes: ['goes, not go'],
        mode: 'repeat',
      },
    ]);
    expect(state.correction?.status).toBe('waiting');
    expect(awaitingRepeat(state)).toBe(true);
    state = reduce([{ type: 'correction_status', id: 'c1', status: 'try_again' }], state);
    expect(awaitingRepeat(state)).toBe(true);
    state = reduce([{ type: 'correction_status', id: 'c1', status: 'done' }], state);
    expect(awaitingRepeat(state)).toBe(false);
    expect(state.correction?.status).toBe('done');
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

describe('Part 2 (cue card and talk)', () => {
  const card: ServerMessage = {
    type: 'cue_card',
    title: 'Describe a place you love.',
    points: ['where it is', 'what you do there'],
    closing: 'and explain why you love it.',
    prepSeconds: 60,
    speakSeconds: 120,
  };
  const monologue = (
    status: 'started' | 'progress' | 'nudge' | 'done',
    extra: Partial<{ text: string | null; covered: number[]; words: number }> = {},
  ): ServerMessage => ({
    type: 'monologue',
    status,
    text: extra.text ?? null,
    covered: extra.covered ?? [],
    words: extra.words ?? 0,
    speakingMs: 0,
  });

  it('moves through prep, talk and discussion', () => {
    let state = applyServerMessage(initialLiveState, card);
    expect(state.phase).toBe('cue_card');
    expect(state.cueCard?.title).toBe('Describe a place you love.');
    state = applyServerMessage(state, monologue('started'));
    expect(state.phase).toBe('monologue');
    state = applyServerMessage(
      state,
      monologue('nudge', { text: 'Maybe talk about where it is.' }),
    );
    expect(state.monologue.nudge).toBe('Maybe talk about where it is.');
    state = applyServerMessage(state, monologue('progress', { covered: [0], words: 30 }));
    expect(state.monologue).toMatchObject({ covered: [0], words: 30, nudge: null });
    state = applyServerMessage(state, monologue('done', { covered: [0, 1], words: 120 }));
    expect(state.phase).toBe('discussion');
    expect(state.monologue.status).toBe('done');
  });

  it('does not count talk utterances as answers', () => {
    let state = applyServerMessage(initialLiveState, card);
    state = applyServerMessage(state, monologue('started'));
    state = applyServerMessage(state, {
      type: 'utterance_end',
      utteranceId: 'u1',
      text: 'It is a small park near my place.',
      turnIndex: 5,
    });
    expect(state.answerWords).toEqual([]);
    expect(state.entries).toHaveLength(1);
  });
});
