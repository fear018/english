import type { TurnState } from '@engt/shared';

/**
 * Turn-taking state machine (T-22, R-01, R-03). Pure: returns the next context and effects.
 *
 * - The AI reply is text only. The user's turn starts as soon as the first reply delta appears;
 *   the reply keeps rendering (`replyStreaming`) while the user may already speak (R-03).
 * - The user's turn ends on the STT utterance end (R-01). If a reply is still streaming, the next
 *   reply waits until it is done (`pendingReply`).
 */
export interface TurnContext {
  state: TurnState;
  replyStreaming: boolean;
  /** The user finished a turn while a reply was in flight; generate once it is done. */
  pendingReply: boolean;
}

export type TurnEvent =
  | { type: 'start' }
  /** First delta of an AI reply arrived. */
  | { type: 'reply_started' }
  | { type: 'reply_done' }
  | { type: 'reply_failed' }
  /** The user's utterance ended with text (STT utterance end). */
  | { type: 'utterance_end' }
  | { type: 'end' };

export type TurnEffect = { type: 'generate_reply' };

export interface TurnResult {
  context: TurnContext;
  effects: TurnEffect[];
}

export const initialTurnContext: TurnContext = {
  state: 'idle',
  replyStreaming: false,
  pendingReply: false,
};

export function turnReducer(context: TurnContext, event: TurnEvent): TurnResult {
  if (context.state === 'ended') return { context, effects: [] };

  switch (event.type) {
    case 'start':
      if (context.state !== 'idle') return { context, effects: [] };
      return {
        context: { ...context, state: 'ai_replying' },
        effects: [{ type: 'generate_reply' }],
      };

    case 'reply_started':
      // R-03: user turn starts as soon as the reply starts to appear.
      return {
        context: {
          ...context,
          state: context.pendingReply ? 'processing' : 'user_turn',
          replyStreaming: true,
        },
        effects: [],
      };

    case 'reply_done':
    case 'reply_failed': {
      if (context.pendingReply) {
        return {
          context: { state: 'processing', replyStreaming: false, pendingReply: false },
          effects: [{ type: 'generate_reply' }],
        };
      }
      return {
        context: { ...context, state: 'user_turn', replyStreaming: false },
        effects: [],
      };
    }

    case 'utterance_end': {
      if (context.state === 'idle') return { context, effects: [] };
      const replyInFlight =
        context.replyStreaming || context.state === 'ai_replying' || context.state === 'processing';
      if (replyInFlight) {
        // Speech during a reply counts as the user's turn; reply after the current one finishes.
        return {
          context: { ...context, state: 'processing', pendingReply: true },
          effects: [],
        };
      }
      return {
        context: { ...context, state: 'processing' },
        effects: [{ type: 'generate_reply' }],
      };
    }

    case 'end':
      return {
        context: { state: 'ended', replyStreaming: false, pendingReply: false },
        effects: [],
      };
  }
}
