import { z } from 'zod';

/**
 * WebSocket protocol for /ws/sessions/:id (T-18).
 * Client sends binary frames with PCM16 LE mono 16 kHz audio, plus JSON control messages.
 */

export const AUDIO_SAMPLE_RATE = 16000;
export const AUDIO_CHUNK_MS = 100;

/* ---------- client → server ---------- */

export const clientMessageSchema = z.discriminatedUnion('type', [
  /** Start the live session (AI opening line, STT stream). */
  z.object({ type: z.literal('start') }),
  /** End the session from the client side. */
  z.object({ type: z.literal('stop') }),
  /** Manual hint request (Space key or button). */
  z.object({ type: z.literal('hint_request') }),
  /** Skip repeating the current correction. */
  z.object({ type: z.literal('skip_correction') }),
  /** Part 2: stop preparing and start talking now. */
  z.object({ type: z.literal('start_monologue') }),
  /** Part 2: the learner finished the talk. */
  z.object({ type: z.literal('end_monologue') }),
  /** Browser VAD detected speech. `at` is client ms since session start. */
  z.object({ type: z.literal('speech_start'), at: z.number().nonnegative() }),
  /** Browser VAD detected the end of speech. */
  z.object({ type: z.literal('speech_end'), at: z.number().nonnegative() }),
]);
export type ClientMessage = z.infer<typeof clientMessageSchema>;

/* ---------- server → client ---------- */

export const turnStateSchema = z.enum(['idle', 'ai_replying', 'user_turn', 'processing', 'ended']);
export type TurnState = z.infer<typeof turnStateSchema>;

/**
 * Practice: warmup (Part 1) → cue_card (Part 2 prep) → monologue (Part 2 talk) → discussion (Part 3).
 * Vlog: prep, record.
 */
export const sessionPhaseSchema = z.enum([
  'warmup',
  'cue_card',
  'monologue',
  'discussion',
  'prep',
  'record',
]);
export type SessionPhase = z.infer<typeof sessionPhaseSchema>;

export const wordTimingSchema = z.object({
  word: z.string(),
  start: z.number(),
  end: z.number(),
  confidence: z.number().optional(),
});
export type WordTimingMessage = z.infer<typeof wordTimingSchema>;

export const hintLevelSchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);
export type HintLevel = z.infer<typeof hintLevelSchema>;

export const hintStatusValueSchema = z.enum(['active', 'used', 'partial', 'ignored']);
export type HintStatusValue = z.infer<typeof hintStatusValueSchema>;

export const hintPayloadSchema = z.object({
  id: z.string(),
  level: hintLevelSchema,
  text: z.string(),
  targetIds: z.array(z.string()),
  turnIndex: z.number().int(),
});
export type HintPayload = z.infer<typeof hintPayloadSchema>;

export const serverMessageSchema = z.discriminatedUnion('type', [
  /** Sent once after the socket is accepted. */
  z.object({
    type: z.literal('ready'),
    sessionId: z.string(),
    mode: z.enum(['practice', 'vlog_prep', 'vlog_record']),
    effectiveMaxL3: z.number().int(),
    l3ManualOnly: z.boolean(),
  }),
  z.object({ type: z.literal('transcript_interim'), text: z.string() }),
  /** A finalized segment of the current utterance (may be one of several). */
  z.object({
    type: z.literal('transcript_final'),
    text: z.string(),
    startMs: z.number(),
    endMs: z.number(),
  }),
  /** The user's utterance ended and was stored. */
  z.object({
    type: z.literal('utterance_end'),
    utteranceId: z.string(),
    text: z.string(),
    turnIndex: z.number().int(),
  }),
  z.object({
    type: z.literal('turn_state'),
    state: turnStateSchema,
    phase: sessionPhaseSchema,
    /** True while an AI reply is still rendering (R-03: the user may already speak). */
    replyStreaming: z.boolean(),
  }),
  z.object({ type: z.literal('ai_reply_delta'), replyId: z.string(), text: z.string() }),
  z.object({
    type: z.literal('ai_reply_done'),
    replyId: z.string(),
    utteranceId: z.string(),
    text: z.string(),
    turnIndex: z.number().int(),
  }),
  z.object({ type: z.literal('hint'), hint: hintPayloadSchema }),
  z.object({ type: z.literal('hint_status'), hintId: z.string(), status: hintStatusValueSchema }),
  z.object({
    type: z.literal('target_hit'),
    targetType: z.enum(['grammar', 'vocab']),
    targetId: z.string(),
    correct: z.boolean(),
    excerpt: z.string(),
    /** Session totals for this target after the hit. */
    sessionCorrect: z.number().int(),
    sessionTotal: z.number().int(),
  }),
  z.object({
    type: z.literal('outline_progress'),
    /** Index into the story arc (see vlog outline), -1 before the opening. */
    currentIndex: z.number().int(),
    completed: z.array(z.number().int()),
    /** One line for the overlay (R-40), or null to keep the current line. */
    overlay: z.string().nullable(),
  }),
  z.object({
    type: z.literal('error'),
    code: z.string(),
    message: z.string(),
    /** The session cannot continue. */
    fatal: z.boolean(),
  }),
  /** Useful spoken chunks for answering the AI's latest question. */
  z.object({
    type: z.literal('word_bank'),
    turnIndex: z.number().int(),
    phrases: z.array(z.string()),
  }),
  /** Word bank phrases the learner used in their last answer. */
  z.object({
    type: z.literal('word_bank_status'),
    turnIndex: z.number().int(),
    used: z.array(z.string()),
  }),
  /** The learner's last utterance had errors: corrected and natural versions to repeat aloud. */
  z.object({
    type: z.literal('correction'),
    id: z.string(),
    turnIndex: z.number().int(),
    original: z.string(),
    corrected: z.string(),
    natural: z.string(),
    notes: z.array(z.string()),
    /** repeat = the conversation waits until the learner repeats (or skips). */
    mode: z.enum(['repeat', 'show']),
  }),
  z.object({
    type: z.literal('correction_status'),
    id: z.string(),
    status: z.enum(['waiting', 'try_again', 'done', 'skipped']),
  }),
  /** Part 2 task: prepare, then talk without interruption. */
  z.object({
    type: z.literal('cue_card'),
    title: z.string(),
    points: z.array(z.string()),
    closing: z.string(),
    prepSeconds: z.number().int(),
    speakSeconds: z.number().int(),
  }),
  /** Part 2 progress: talk started / a nudge on a pause / talk finished. */
  z.object({
    type: z.literal('monologue'),
    status: z.enum(['started', 'progress', 'nudge', 'done']),
    /** Nudge text (next point to talk about). */
    text: z.string().nullable(),
    /** Points of the card already covered (indexes). */
    covered: z.array(z.number().int()),
    words: z.number().int(),
    speakingMs: z.number().int(),
  }),
  z.object({ type: z.literal('session_ended'), sessionId: z.string() }),
]);
export type ServerMessage = z.infer<typeof serverMessageSchema>;
export type ServerMessageOf<T extends ServerMessage['type']> = Extract<ServerMessage, { type: T }>;

/* ---------- REST for sessions ---------- */

export const sessionModeSchema = z.enum(['practice', 'vlog_prep', 'vlog_record']);
export type SessionMode = z.infer<typeof sessionModeSchema>;

export const createSessionBodySchema = z.object({
  mode: sessionModeSchema,
  unitId: z.string().min(1),
  /** vlog_record only: the prep session whose outline is used. */
  prepSessionId: z.string().uuid().optional(),
});
export type CreateSessionBody = z.infer<typeof createSessionBodySchema>;

export const utteranceSchema = z.object({
  id: z.string(),
  speaker: z.enum(['user', 'ai']),
  turnIndex: z.number().int(),
  text: z.string(),
  startMs: z.number().nullable(),
  endMs: z.number().nullable(),
  /** Session phase when it was said (practice: warmup, monologue, discussion…). */
  phase: z.string().nullable(),
});
export type Utterance = z.infer<typeof utteranceSchema>;

export const sessionSchema = z.object({
  id: z.string(),
  mode: sessionModeSchema,
  unitId: z.string(),
  status: z.enum(['active', 'ended']),
  startedAt: z.string(),
  endedAt: z.string().nullable(),
  prepSessionId: z.string().nullable(),
  effectiveMaxL3: z.number().int().nullable(),
  l3ManualOnly: z.boolean(),
  /** Practice: the session's Part 2 cue card title. */
  topic: z.string().nullable(),
  /** Story retelling sessions: the story. */
  storyId: z.string().nullable(),
});
export type Session = z.infer<typeof sessionSchema>;

export const sessionDetailSchema = sessionSchema.extend({
  utterances: z.array(utteranceSchema),
});
export type SessionDetail = z.infer<typeof sessionDetailSchema>;
