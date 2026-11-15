import { randomUUID } from 'node:crypto';
import type { ClientMessage, ServerMessage, SessionPhase } from '@engt/shared';
import type { FastifyBaseLogger } from 'fastify';
import type { Db } from '../../db/client.js';
import type { SttFinalSegment, SttProvider, SttStream } from '../../providers/stt/index.js';
import {
  insertUtterance,
  listUtterances,
  type SessionRow,
  type UtteranceRow,
} from './repository.js';
import {
  initialTurnContext,
  turnReducer,
  type TurnContext,
  type TurnEvent,
} from './turn-machine.js';

export interface TranscriptTurn {
  speaker: 'user' | 'ai';
  turnIndex: number;
  text: string;
  /** Session phase when it was said (null for older sessions). */
  phase?: string | null;
}

/** What a mode controller can do with the live session. */
export interface LiveSessionApi {
  readonly session: SessionRow;
  send(message: ServerMessage): void;
  /** Full transcript so far (user and AI), oldest first. */
  transcript(): TranscriptTurn[];
  /** Index of the current user turn (the last AI turn index + 1 while waiting for the user). */
  currentTurnIndex(): number;
  /** True while browser VAD reports speech. */
  isUserSpeaking(): boolean;
  /** Finalized STT text of the user's utterance in progress. */
  pendingUserText(): string;
  turnState(): TurnContext;
  /** Generates the next AI reply now (e.g. after the learner skipped a correction). */
  continueConversation(): void;
  log: FastifyBaseLogger;
}

/**
 * Mode-specific behaviour (practice, vlog prep, vlog record).
 * The core handles STT, turn-taking, persistence and reply streaming.
 */
export interface ModeController {
  phase(): SessionPhase;
  /** Whether the AI talks in this mode (vlog recording has no dialog). */
  readonly hasDialog: boolean;
  /** Produces the next AI reply as text deltas, or null for no reply. */
  nextReply(lastUserUtterance: UtteranceRow | null): AsyncIterable<string> | null;
  onAttach?(api: LiveSessionApi): void;
  onReplyDone?(utterance: UtteranceRow): Promise<void> | void;
  onUserUtterance?(utterance: UtteranceRow): Promise<void> | void;
  onSpeechStart?(): void;
  onSpeechEnd?(): void;
  onHintRequest?(): void;
  onSkipCorrection?(): void;
  /** Part 2: the learner wants to start talking before the preparation time is over. */
  onStartMonologue?(): void;
  /** Part 2: the learner says they are done talking. */
  onEndMonologue?(): void;
  onTurnState?(context: TurnContext): void;
  onEnd?(): Promise<void> | void;
}

export interface LiveSessionDeps {
  db: Db;
  stt: SttProvider;
  session: SessionRow;
  controller: ModeController;
  send: (message: ServerMessage) => void;
  log: FastifyBaseLogger;
  sampleRate: number;
  turnEndSilenceMs: number;
}

/**
 * One live session over one WebSocket connection (T-20).
 * Flow: client `start` → STT stream + AI opening; audio frames → STT; STT utterance end →
 * stored user utterance → controller hooks → next AI reply (streamed as text, R-02, R-03).
 */
export class LiveSession implements LiveSessionApi {
  readonly session: SessionRow;
  readonly log: FastifyBaseLogger;
  private stt: SttStream | undefined;
  private turn: TurnContext = initialTurnContext;
  private turns: TranscriptTurn[] = [];
  private nextTurnIndex = 0;
  private segments: SttFinalSegment[] = [];
  private speaking = false;
  private lastUserUtterance: UtteranceRow | null = null;
  private closed = false;
  private started = false;
  /** Serializes utterance handling so DB writes and hooks run in order. */
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly deps: LiveSessionDeps) {
    this.session = deps.session;
    this.log = deps.log;
  }

  /* ---------- LiveSessionApi ---------- */

  send(message: ServerMessage): void {
    if (!this.closed || message.type === 'session_ended' || message.type === 'error') {
      this.deps.send(message);
    }
  }

  transcript(): TranscriptTurn[] {
    return [...this.turns];
  }

  currentTurnIndex(): number {
    return this.nextTurnIndex;
  }

  isUserSpeaking(): boolean {
    return this.speaking;
  }

  turnState(): TurnContext {
    return this.turn;
  }

  continueConversation(): void {
    if (this.deps.controller.hasDialog && !this.closed) this.dispatch({ type: 'utterance_end' });
  }

  pendingUserText(): string {
    return this.segments.map((s) => s.text).join(' ');
  }

  /* ---------- lifecycle ---------- */

  /** Loads history (reconnects resume the transcript) and attaches the controller. */
  async init(): Promise<void> {
    const rows = await listUtterances(this.deps.db, this.session.id);
    this.turns = rows.map((r) => ({
      speaker: r.speaker,
      turnIndex: r.turnIndex,
      text: r.text,
      phase: r.phase,
    }));
    this.nextTurnIndex = rows.length > 0 ? Math.max(...rows.map((r) => r.turnIndex)) + 1 : 0;
    this.lastUserUtterance = [...rows].reverse().find((r) => r.speaker === 'user') ?? null;
    this.deps.controller.onAttach?.(this);
  }

  async start(): Promise<void> {
    if (this.started || this.closed) return;
    this.started = true;
    try {
      this.stt = await this.deps.stt.open(
        { sampleRate: this.deps.sampleRate, utteranceEndMs: this.deps.turnEndSilenceMs },
        {
          onInterim: (text) => this.send({ type: 'transcript_interim', text }),
          onFinal: (segment) => {
            this.segments.push(segment);
            this.send({
              type: 'transcript_final',
              text: segment.text,
              startMs: segment.startMs,
              endMs: segment.endMs,
            });
          },
          onUtteranceEnd: () => void this.enqueue(() => this.handleUtteranceEnd()),
          onError: (error) => {
            this.log.warn({ err: error }, 'STT error');
            this.send({ type: 'error', code: 'STT_ERROR', message: error.message, fatal: false });
          },
          onClose: () => {
            if (!this.closed) {
              this.send({
                type: 'error',
                code: 'STT_CLOSED',
                message: 'Speech recognition disconnected. End the session and start a new one.',
                fatal: true,
              });
            }
          },
        },
      );
    } catch (error) {
      this.log.error({ err: error }, 'Failed to open STT stream');
      this.send({
        type: 'error',
        code: 'STT_UNAVAILABLE',
        message: 'Could not connect to speech recognition.',
        fatal: true,
      });
      return;
    }
    if (this.deps.controller.hasDialog) {
      this.dispatch({ type: 'start' });
    } else {
      // No AI dialog (vlog recording): the user's turn starts right away.
      this.turn = { state: 'user_turn', replyStreaming: false, pendingReply: false };
      this.emitTurnState();
    }
  }

  handleAudio(chunk: Buffer): void {
    if (!this.closed && this.started) this.stt?.push(chunk);
  }

  handleClientMessage(message: ClientMessage): void {
    switch (message.type) {
      case 'start':
        void this.start();
        break;
      case 'stop':
        void this.close();
        break;
      case 'hint_request':
        this.deps.controller.onHintRequest?.();
        break;
      case 'skip_correction':
        this.deps.controller.onSkipCorrection?.();
        break;
      case 'start_monologue':
        this.deps.controller.onStartMonologue?.();
        break;
      case 'end_monologue':
        this.deps.controller.onEndMonologue?.();
        break;
      case 'speech_start':
        this.speaking = true;
        this.deps.controller.onSpeechStart?.();
        break;
      case 'speech_end':
        this.speaking = false;
        this.deps.controller.onSpeechEnd?.();
        break;
    }
  }

  /** Closes STT and lets pending work finish. Idempotent. */
  async close(): Promise<void> {
    if (this.closed) return;
    // Flush a final utterance that STT already finalized but did not end yet.
    if (this.segments.length > 0) {
      await this.enqueue(() => this.handleUtteranceEnd());
    }
    this.closed = true;
    this.dispatch({ type: 'end' });
    await this.stt?.close().catch((error: unknown) => this.log.warn({ err: error }, 'STT close'));
    await this.queue.catch(() => undefined);
    await this.deps.controller.onEnd?.();
  }

  /** Resolves when queued utterance work is done (tests). */
  idle(): Promise<void> {
    return this.queue;
  }

  /* ---------- internals ---------- */

  private enqueue(task: () => Promise<void>): Promise<void> {
    this.queue = this.queue.then(task).catch((error: unknown) => {
      this.log.error({ err: error }, 'Live session task failed');
      this.send({
        type: 'error',
        code: 'INTERNAL',
        message: 'Something went wrong.',
        fatal: false,
      });
    });
    return this.queue;
  }

  private dispatch(event: TurnEvent): void {
    const previous = this.turn;
    const result = turnReducer(this.turn, event);
    this.turn = result.context;
    if (
      previous.state !== this.turn.state ||
      previous.replyStreaming !== this.turn.replyStreaming
    ) {
      this.emitTurnState();
    }
    for (const effect of result.effects) {
      if (effect.type === 'generate_reply') void this.runReply();
    }
  }

  private emitTurnState(): void {
    this.send({
      type: 'turn_state',
      state: this.turn.state,
      phase: this.deps.controller.phase(),
      replyStreaming: this.turn.replyStreaming,
    });
    this.deps.controller.onTurnState?.(this.turn);
  }

  private async handleUtteranceEnd(): Promise<void> {
    const segments = this.segments.splice(0);
    const text = segments
      .map((s) => s.text)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) return;
    const turnIndex = this.nextTurnIndex++;
    const phase = this.deps.controller.phase();
    const utterance = await insertUtterance(this.deps.db, {
      sessionId: this.session.id,
      speaker: 'user',
      turnIndex,
      text,
      startMs: segments[0]?.startMs ?? null,
      endMs: segments.at(-1)?.endMs ?? null,
      words: segments.flatMap((s) => s.words),
      phase,
    });
    this.turns.push({ speaker: 'user', turnIndex, text, phase });
    this.lastUserUtterance = utterance;
    this.send({ type: 'utterance_end', utteranceId: utterance.id, text, turnIndex });
    try {
      await this.deps.controller.onUserUtterance?.(utterance);
    } catch (error) {
      this.log.error({ err: error }, 'onUserUtterance failed');
    }
    if (this.deps.controller.hasDialog) this.dispatch({ type: 'utterance_end' });
  }

  private async runReply(): Promise<void> {
    if (this.closed) return;
    const replyId = randomUUID();
    let text = '';
    let started = false;
    try {
      const stream = this.deps.controller.nextReply(this.lastUserUtterance);
      if (stream) {
        for await (const delta of stream) {
          if (this.closed) break;
          if (!delta) continue;
          if (!started) {
            started = true;
            this.dispatch({ type: 'reply_started' });
          }
          text += delta;
          this.send({ type: 'ai_reply_delta', replyId, text: delta });
        }
      }
      text = text.trim();
      if (!text) {
        this.dispatch({ type: 'reply_done' });
        return;
      }
      const turnIndex = this.nextTurnIndex++;
      const phase = this.deps.controller.phase();
      const utterance = await insertUtterance(this.deps.db, {
        sessionId: this.session.id,
        speaker: 'ai',
        turnIndex,
        text,
        phase,
      });
      this.turns.push({ speaker: 'ai', turnIndex, text, phase });
      this.send({ type: 'ai_reply_done', replyId, utteranceId: utterance.id, text, turnIndex });
      await this.deps.controller.onReplyDone?.(utterance);
      this.dispatch({ type: 'reply_done' });
    } catch (error) {
      this.log.error({ err: error }, 'AI reply failed');
      this.send({
        type: 'error',
        code: 'REPLY_FAILED',
        message: 'The AI partner could not reply. Keep talking or try again.',
        fatal: false,
      });
      this.dispatch({ type: 'reply_failed' });
    }
  }
}
