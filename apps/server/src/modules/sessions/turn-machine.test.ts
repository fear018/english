import { describe, expect, it } from 'vitest';
import {
  initialTurnContext,
  turnReducer,
  type TurnContext,
  type TurnEvent,
} from './turn-machine.js';

function run(events: TurnEvent[], from: TurnContext = initialTurnContext) {
  let context = from;
  const effects: string[] = [];
  for (const event of events) {
    const result = turnReducer(context, event);
    context = result.context;
    effects.push(...result.effects.map((e) => `${event.type}->${e.type}`));
  }
  return { context, effects };
}

describe('turnReducer', () => {
  it('start: idle -> ai_replying and asks for the opening reply', () => {
    const { context, effects } = run([{ type: 'start' }]);
    expect(context.state).toBe('ai_replying');
    expect(effects).toEqual(['start->generate_reply']);
  });

  it('ignores a second start', () => {
    expect(run([{ type: 'start' }, { type: 'start' }]).effects).toHaveLength(1);
  });

  it('R-03: user turn starts when the reply starts to appear', () => {
    const { context } = run([{ type: 'start' }, { type: 'reply_started' }]);
    expect(context).toEqual({ state: 'user_turn', replyStreaming: true, pendingReply: false });
  });

  it('reply done keeps the user turn and clears streaming', () => {
    const { context } = run([{ type: 'start' }, { type: 'reply_started' }, { type: 'reply_done' }]);
    expect(context).toEqual({ state: 'user_turn', replyStreaming: false, pendingReply: false });
  });

  it('R-01: utterance end in user turn -> processing and generates a reply', () => {
    const { context, effects } = run([
      { type: 'start' },
      { type: 'reply_started' },
      { type: 'reply_done' },
      { type: 'utterance_end' },
    ]);
    expect(context.state).toBe('processing');
    expect(effects).toEqual(['start->generate_reply', 'utterance_end->generate_reply']);
  });

  it('R-03: speech while the reply is still rendering counts as the user turn; reply waits', () => {
    const { context, effects } = run([
      { type: 'start' },
      { type: 'reply_started' },
      { type: 'utterance_end' }, // user answered while the reply was still streaming
    ]);
    expect(context).toEqual({ state: 'processing', replyStreaming: true, pendingReply: true });
    expect(effects).toEqual(['start->generate_reply']);

    const after = run([{ type: 'reply_done' }], context);
    expect(after.context).toEqual({
      state: 'processing',
      replyStreaming: false,
      pendingReply: false,
    });
    expect(after.effects).toEqual(['reply_done->generate_reply']);
  });

  it('speech before the first delta is queued too', () => {
    const { context } = run([{ type: 'start' }, { type: 'utterance_end' }]);
    expect(context.pendingReply).toBe(true);
    const next = run([{ type: 'reply_started' }, { type: 'reply_done' }], context);
    expect(next.context.state).toBe('processing');
    expect(next.effects).toEqual(['reply_done->generate_reply']);
  });

  it('a failed reply returns to the user turn', () => {
    const { context } = run([
      { type: 'start' },
      { type: 'reply_started' },
      { type: 'reply_done' },
      { type: 'utterance_end' },
      { type: 'reply_failed' },
    ]);
    expect(context.state).toBe('user_turn');
  });

  it('ignores utterance end before start', () => {
    expect(run([{ type: 'utterance_end' }]).context.state).toBe('idle');
  });

  it('end is terminal', () => {
    const { context, effects } = run([
      { type: 'start' },
      { type: 'end' },
      { type: 'reply_started' },
      { type: 'utterance_end' },
    ]);
    expect(context).toEqual({ state: 'ended', replyStreaming: false, pendingReply: false });
    expect(effects).toEqual(['start->generate_reply']);
  });
});
