import type {
  HintPayload,
  HintStatusValue,
  ServerMessage,
  SessionMode,
  SessionPhase,
  TurnState,
} from '@engt/shared';

export interface TranscriptEntry {
  id: string;
  speaker: 'user' | 'ai';
  text: string;
  turnIndex: number;
}

export interface TargetTally {
  correct: number;
  total: number;
}

export interface LiveState {
  sessionId: string | null;
  mode: SessionMode | null;
  effectiveMaxL3: number;
  l3ManualOnly: boolean;
  turnState: TurnState;
  phase: SessionPhase;
  replyStreaming: boolean;
  /** Finished turns, oldest first. */
  entries: TranscriptEntry[];
  /** In-progress user utterance: finalized segments + current interim text. */
  pendingFinals: string[];
  interim: string;
  /** AI reply currently rendering. */
  streamingReply: { id: string; text: string } | null;
  hints: HintPayload[];
  hintStatuses: Record<string, HintStatusValue>;
  /** Session tallies per target id (live checklist). */
  targets: Record<string, TargetTally>;
  lastHit: { targetId: string; correct: boolean; excerpt: string } | null;
  outline: { currentIndex: number; completed: number[]; overlay: string | null };
  error: { code: string; message: string; fatal: boolean } | null;
  ended: boolean;
  /** Useful chunks for the AI's latest question and the ones already used. */
  wordBank: { turnIndex: number; phrases: string[]; used: string[] } | null;
  /** Word counts of the learner's finished answers, oldest first. */
  answerWords: number[];
  /** Latest correction of the learner's answer (fix and repeat). */
  correction: {
    id: string;
    original: string;
    corrected: string;
    natural: string;
    notes: string[];
    mode: 'repeat' | 'show';
    status: 'waiting' | 'try_again' | 'done' | 'skipped' | 'shown';
  } | null;
  /** Part 2 task (practice). */
  cueCard: {
    title: string;
    points: string[];
    closing: string;
    prepSeconds: number;
    speakSeconds: number;
  } | null;
  /** Part 2 talk progress. */
  monologue: {
    status: 'idle' | 'speaking' | 'done';
    covered: number[];
    words: number;
    speakingMs: number;
    /** Latest nudge on a pause. */
    nudge: string | null;
  };
}

export const initialLiveState: LiveState = {
  sessionId: null,
  mode: null,
  effectiveMaxL3: 0,
  l3ManualOnly: false,
  turnState: 'idle',
  phase: 'warmup',
  replyStreaming: false,
  entries: [],
  pendingFinals: [],
  interim: '',
  streamingReply: null,
  hints: [],
  hintStatuses: {},
  targets: {},
  lastHit: null,
  outline: { currentIndex: -1, completed: [], overlay: null },
  error: null,
  ended: false,
  wordBank: null,
  answerWords: [],
  correction: null,
  cueCard: null,
  monologue: { status: 'idle', covered: [], words: 0, speakingMs: 0, nudge: null },
};

/** True during the Part 2 preparation or talk (no AI replies, no answer counting). */
export function inPart2(state: LiveState): boolean {
  return state.phase === 'cue_card' || state.phase === 'monologue';
}

/** Pure reducer for server messages (T-21). */
export function applyServerMessage(state: LiveState, message: ServerMessage): LiveState {
  switch (message.type) {
    case 'ready':
      return {
        ...state,
        sessionId: message.sessionId,
        mode: message.mode,
        effectiveMaxL3: message.effectiveMaxL3,
        l3ManualOnly: message.l3ManualOnly,
        error: null,
      };
    case 'transcript_interim':
      return { ...state, interim: message.text };
    case 'transcript_final':
      return { ...state, pendingFinals: [...state.pendingFinals, message.text], interim: '' };
    case 'utterance_end':
      return {
        ...state,
        pendingFinals: [],
        interim: '',
        answerWords: inPart2(state)
          ? state.answerWords
          : [...state.answerWords, countWords(message.text)],
        entries: [
          ...state.entries,
          {
            id: message.utteranceId,
            speaker: 'user',
            text: message.text,
            turnIndex: message.turnIndex,
          },
        ],
      };
    case 'turn_state':
      return {
        ...state,
        turnState: message.state,
        phase: message.phase,
        replyStreaming: message.replyStreaming,
      };
    case 'ai_reply_delta': {
      const current = state.streamingReply?.id === message.replyId ? state.streamingReply.text : '';
      return { ...state, streamingReply: { id: message.replyId, text: current + message.text } };
    }
    case 'ai_reply_done':
      return {
        ...state,
        streamingReply: state.streamingReply?.id === message.replyId ? null : state.streamingReply,
        entries: [
          ...state.entries,
          {
            id: message.utteranceId,
            speaker: 'ai',
            text: message.text,
            turnIndex: message.turnIndex,
          },
        ],
      };
    case 'hint':
      return {
        ...state,
        hints: [...state.hints, message.hint],
        hintStatuses: { ...state.hintStatuses, [message.hint.id]: 'active' },
      };
    case 'hint_status':
      return {
        ...state,
        hintStatuses: { ...state.hintStatuses, [message.hintId]: message.status },
      };
    case 'target_hit':
      return {
        ...state,
        targets: {
          ...state.targets,
          [message.targetId]: { correct: message.sessionCorrect, total: message.sessionTotal },
        },
        lastHit: { targetId: message.targetId, correct: message.correct, excerpt: message.excerpt },
      };
    case 'outline_progress':
      return {
        ...state,
        outline: {
          currentIndex: message.currentIndex,
          completed: message.completed,
          overlay: message.overlay ?? state.outline.overlay,
        },
      };
    case 'error':
      return {
        ...state,
        error: { code: message.code, message: message.message, fatal: message.fatal },
      };
    case 'word_bank':
      return {
        ...state,
        wordBank: { turnIndex: message.turnIndex, phrases: message.phrases, used: [] },
      };
    case 'word_bank_status':
      if (!state.wordBank || state.wordBank.turnIndex !== message.turnIndex) return state;
      return {
        ...state,
        wordBank: {
          ...state.wordBank,
          used: [...new Set([...state.wordBank.used, ...message.used])],
        },
      };
    case 'correction':
      return {
        ...state,
        correction: {
          id: message.id,
          original: message.original,
          corrected: message.corrected,
          natural: message.natural,
          notes: message.notes,
          mode: message.mode,
          status: message.mode === 'repeat' ? 'waiting' : 'shown',
        },
      };
    case 'correction_status':
      if (!state.correction || state.correction.id !== message.id) return state;
      return { ...state, correction: { ...state.correction, status: message.status } };
    case 'cue_card':
      return {
        ...state,
        phase: 'cue_card',
        wordBank: null,
        cueCard: {
          title: message.title,
          points: message.points,
          closing: message.closing,
          prepSeconds: message.prepSeconds,
          speakSeconds: message.speakSeconds,
        },
      };
    case 'monologue': {
      const monologue = {
        covered: message.covered,
        words: message.words,
        speakingMs: message.speakingMs,
      };
      switch (message.status) {
        case 'started':
          return {
            ...state,
            phase: 'monologue',
            monologue: { ...monologue, status: 'speaking', nudge: null },
          };
        case 'progress':
          return {
            ...state,
            monologue: { ...state.monologue, ...monologue, nudge: null },
          };
        case 'nudge':
          return { ...state, monologue: { ...state.monologue, ...monologue, nudge: message.text } };
        case 'done':
          return {
            ...state,
            phase: 'discussion',
            monologue: { ...monologue, status: 'done', nudge: null },
          };
      }
      return state;
    }
    case 'session_ended':
      return { ...state, ended: true, turnState: 'ended' };
  }
}

/** The hint currently shown: the newest hint that is still active. */
export function activeHint(state: LiveState): HintPayload | null {
  for (let i = state.hints.length - 1; i >= 0; i--) {
    const hint = state.hints[i];
    if (hint && state.hintStatuses[hint.id] === 'active') return hint;
  }
  return null;
}

/** Spoken words in a text (fillers like um/uh are ignored). */
export function countWords(text: string): number {
  return text
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z']/g, ''))
    .filter((w) => w && !['um', 'uh', 'er', 'erm', 'hmm', 'mm', 'ah'].includes(w)).length;
}

/** True while the conversation waits for the learner to repeat a corrected sentence. */
export function awaitingRepeat(state: LiveState): boolean {
  const status = state.correction?.status;
  return status === 'waiting' || status === 'try_again';
}

/** Text of the user's utterance in progress. */
export function pendingUserText(state: LiveState): string {
  return [...state.pendingFinals, state.interim].filter(Boolean).join(' ');
}
