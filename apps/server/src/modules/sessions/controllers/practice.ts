import { randomUUID } from 'node:crypto';
import type { Settings, SessionPhase, UnitDetail } from '@engt/shared';
import type { AppConfig } from '../../../config/index.js';
import type { Db } from '../../../db/client.js';
import type { RecurringError } from '../../../db/schema/index.js';
import { chunked, concatStreams } from '../../../lib/stream.js';
import { partnerReplyPrompt, type PartnerReplyInput } from '../../../prompts/partner-reply.js';
import { rollingSummaryPrompt } from '../../../prompts/rolling-summary.js';
import { runJsonPrompt, runTextPrompt, streamTextPrompt } from '../../../prompts/types.js';
import { correctionPrompt, type CorrectionResult } from '../../../prompts/correction.js';
import {
  findPhrase,
  lemmaCandidates,
  normalize,
  sameLemma,
  tokenSetContainment,
  tokenSetSimilarity,
  tokenize,
  wordCount,
} from '../../../lib/text.js';
import { wordBankPrompt } from '../../../prompts/word-bank.js';
import type { LlmClient } from '../../../providers/llm/index.js';
import {
  buildConversationContext,
  turnsToSummarize,
  type ConversationContext,
} from '../../conversation/context.js';
import { HintPolicy, type HintTrigger } from '../../hints/policy.js';
import {
  insertHint,
  listSessionHints,
  resolveHintRow,
  type HintRow,
} from '../../hints/repository.js';
import { generateHint } from '../../hints/service.js';
import { resolveHint } from '../../hints/tracking.js';
import { listSessionUsages } from '../../targets/repository.js';
import { TargetTracker } from '../../targets/tracker.js';
import type { CefrLevel } from '../../wordlist/wordlist.js';
import type { LiveSessionApi, ModeController } from '../live-session.js';
import { updateRollingSummary, type SessionRow, type UtteranceRow } from '../repository.js';
import type { TurnContext } from '../turn-machine.js';

export const WARMUP_DURATION_MS = 2 * 60 * 1000;

/** Follow-ups after a short warm-up answer (asked once per question). */
export const SAY_MORE = [
  "Okay, and why's that?",
  'Tell me a bit more. Like when, or with who?',
  'Nice, can you add a detail or two?',
  'Wait, how come?',
];

export const MAX_REPEAT_ATTEMPTS = 2;

const PRAISE = ['Nice!', 'Perfect!', 'Love that.', 'Sounds great.', 'Totally natural.'];

/** True when the learner's repetition is close to the corrected or the natural version. */
export function isRepeatOf(text: string, target: { corrected: string; natural: string }): boolean {
  const score = Math.max(
    tokenSetSimilarity(text, target.corrected),
    tokenSetSimilarity(text, target.natural),
    tokenSetContainment(target.corrected, text),
  );
  return score >= 0.7;
}

/** Feedback before the next warm-up question. */
export function warmupFeedback(
  resume: 'done' | 'skipped' | null,
  check: CorrectionResult | null,
  index: number,
): string {
  if (resume === 'done') return "That's it!";
  if (resume === 'skipped') return "No worries, let's keep going.";
  if (check?.needsFix) return '';
  return PRAISE[index % PRAISE.length] ?? 'Nice!';
}

/** True when every word of a word bank phrase shows up in order in the answer. */
export function usesPhrase(answer: string, phrase: string): boolean {
  const sequence = tokenize(answer).map(lemmaCandidates);
  const wanted = tokenize(phrase).map(lemmaCandidates);
  return wanted.length > 0 && findPhrase(sequence, wanted, 2, sameLemma) !== null;
}

/** "My daily routine" → "your daily routine"; other titles in lower case. */
export function unitTopic(title: string): string {
  return title.replace(/^my\b/i, 'your').replace(/^./, (c) => c.toLowerCase());
}

/** Lowercases the first letter unless the word is "I" or "I'm"-like. */
export function lowerFirst(text: string): string {
  return /^I\b/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1);
}

export interface PracticeDeps {
  db: Db;
  llm: LlmClient;
  config: AppConfig;
  session: SessionRow;
  settings: Settings;
  unit: UnitDetail;
  recurringErrors: RecurringError[];
  /** Topic for free dialog (rotates per session). */
  topic: string;
  /** Returns CEFR words above the allowed level in a text, or null when no word list is loaded. */
  findHardWords: ((text: string, maxLevel: CefrLevel) => Promise<string[]>) | null;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => NodeJS.Timeout;
  clearTimer?: (timer: NodeJS.Timeout) => void;
}

/** Words more than one level above the learner are too hard (T-25). */
const MAX_WORD_LEVEL: Record<'B1' | 'B2', CefrLevel> = { B1: 'B2', B2: 'C1' };

/**
 * Practice mode (T-25, T-27, T-30..T-35): 2-minute warm-up drill with one-line feedback, then
 * free dialog steered toward unit targets. Tiered hints on silence or request, live target tracking.
 */
export class PracticeController implements ModeController {
  readonly hasDialog = true;
  private api: LiveSessionApi | undefined;
  private currentPhase: SessionPhase = 'warmup';
  private warmupIndex = -1;
  private readonly policy: HintPolicy;
  private readonly tracker: TargetTracker;
  private hintRows: HintRow[] = [];
  private hintInFlight = false;
  private silenceTimer: NodeJS.Timeout | undefined;
  private summary: string | null;
  private summarizedThroughTurn: number;
  private summarizing = false;
  private background: Promise<void> = Promise.resolve();
  private readonly now: () => number;
  private readonly setTimer: (fn: () => void, ms: number) => NodeJS.Timeout;
  private readonly clearTimer: (timer: NodeJS.Timeout) => void;
  private ended = false;
  private expandedWarmupIndex = -1;
  /** The learner's last real answer (not a repetition). */
  private answer: UtteranceRow | null = null;
  private lastCheck: CorrectionResult | null = null;
  private correction: { id: string; corrected: string; natural: string; attempts: number } | null =
    null;
  private resume: 'done' | 'skipped' | null = null;
  private wordBank: { turnIndex: number; phrases: string[] } | null = null;
  private readonly offeredPhrases: string[] = [];
  private wordBankUsed = 0;
  private readonly pending = new Set<Promise<void>>();

  constructor(private readonly deps: PracticeDeps) {
    this.now = deps.now ?? (() => Date.now());
    this.setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = deps.clearTimer ?? ((timer) => clearTimeout(timer));
    this.summary = deps.session.rollingSummary;
    this.summarizedThroughTurn = deps.session.summarizedThroughTurn;
    this.policy = new HintPolicy({
      maxL3: deps.session.effectiveMaxL3 ?? deps.settings.maxL3Hints,
      l3ManualOnly: deps.session.l3ManualOnly,
    });
    this.tracker = new TargetTracker({
      db: deps.db,
      llm: deps.llm,
      unit: deps.unit,
      sessionId: deps.session.id,
      send: (message) => this.api?.send(message),
    });
  }

  /** Loads state of an earlier connection of the same session (resume). */
  async load(): Promise<void> {
    this.hintRows = await listSessionHints(this.deps.db, this.deps.session.id);
    const l3Used = this.hintRows.filter((h) => h.level === 3).length;
    for (let i = 0; i < l3Used; i++) this.policy.record(3);
    this.policy.newTurn();
    this.tracker.load(await listSessionUsages(this.deps.db, this.deps.session.id));
  }

  onAttach(api: LiveSessionApi): void {
    this.api = api;
    const aiTurns = api.transcript().filter((t) => t.speaker === 'ai').length;
    if (aiTurns > 0) {
      // Resumed session: estimate where the warm-up stopped.
      const elapsed = this.now() - this.deps.session.startedAt.getTime();
      const prompts = this.deps.unit.warmupPrompts.length;
      this.warmupIndex = Math.min(aiTurns - 1, prompts - 1);
      this.currentPhase = elapsed < WARMUP_DURATION_MS && aiTurns < prompts ? 'warmup' : 'free';
    }
  }

  phase(): SessionPhase {
    return this.currentPhase;
  }

  /* ---------- replies ---------- */

  private context(): ConversationContext {
    const api = this.requireApi();
    return buildConversationContext({
      unit: this.deps.unit,
      level: this.deps.settings.level,
      cohostStyle: this.deps.settings.cohostStyle,
      hitCounts: this.tracker.hitCounts(),
      recurringErrors: this.deps.recurringErrors,
      rollingSummary: this.summary,
      summarizedThroughTurn: this.summarizedThroughTurn,
      turns: api.transcript(),
      hintsShown: this.hintRows.map((h) => h.text),
    });
  }

  private requireApi(): LiveSessionApi {
    if (!this.api) throw new Error('Controller not attached');
    return this.api;
  }

  private lastAiMessage(): string | null {
    const turns = this.api?.transcript() ?? [];
    for (let i = turns.length - 1; i >= 0; i--) {
      const turn = turns[i];
      if (turn?.speaker === 'ai') return turn.text;
    }
    return null;
  }

  /** Free-dialog reply. With a word list, the reply is buffered and regenerated once if too hard. */
  private partnerReply(instruction?: string): AsyncIterable<string> {
    const short = instruction ? undefined : this.lastAnswerIfShort();
    const input: PartnerReplyInput = {
      context: this.context(),
      topic: this.deps.topic,
      ...(instruction ? { instruction } : {}),
      ...(short !== undefined ? { shortAnswerWords: short } : {}),
    };
    const options = { sessionId: this.deps.session.id };
    const findHardWords = this.deps.findHardWords;
    if (!findHardWords) return streamTextPrompt(this.deps.llm, partnerReplyPrompt, input, options);

    const llm = this.deps.llm;
    const maxLevel = MAX_WORD_LEVEL[this.deps.settings.level];
    return (async function* () {
      let text = await runTextPrompt(llm, partnerReplyPrompt, input, options);
      const hard = await findHardWords(text, maxLevel);
      if (hard.length > 0) {
        text = await runTextPrompt(
          llm,
          partnerReplyPrompt,
          {
            ...input,
            instruction: `${instruction ? `${instruction} ` : ''}Use simpler words instead of: ${hard.join(', ')}.`,
          },
          { ...options, purpose: 'partner_reply:simplify' },
        );
      }
      yield* chunked(text);
    })();
  }

  private timed(stream: AsyncIterable<string>, purpose: string): AsyncIterable<string> {
    const startedAt = this.now();
    const log = this.api?.log;
    return (async function* () {
      let first = true;
      for await (const chunk of stream) {
        if (first) {
          first = false;
          log?.info({ purpose, latencyMs: Date.now() - startedAt }, 'reply first token');
        }
        yield chunk;
      }
    })();
  }

  nextReply(lastUser: UtteranceRow | null): AsyncIterable<string> | null {
    const prompts = this.deps.unit.warmupPrompts;
    const aiTurns = this.api?.transcript().filter((t) => t.speaker === 'ai').length ?? 0;

    // Opening line: no model call, so the session starts instantly.
    if (aiTurns === 0) {
      this.currentPhase = 'warmup';
      this.warmupIndex = 0;
      const first = prompts[0];
      if (!first) {
        this.currentPhase = 'free';
        return this.timed(
          this.partnerReply(
            'Greet the learner warmly in one sentence, then ask an opening question about the topic.',
          ),
          'partner_reply',
        );
      }
      return chunked(
        `Hey! Quick warm-up first, a few easy questions about ${unitTopic(this.deps.unit.title)}. So, ${lowerFirst(first)}`,
      );
    }

    // Fix and repeat: wait until the learner repeated (or skipped) the corrected sentence.
    if (this.correction) return null;
    const answer = this.answer ?? lastUser;
    const resume = this.takeResume();

    if (this.currentPhase === 'warmup' && answer) {
      const feedback = warmupFeedback(resume, this.lastCheck, this.warmupIndex);
      // A short answer gets one "say more" follow-up before the next question.
      if (
        wordCount(answer.text) < this.deps.config.thresholds.shortAnswerWords &&
        this.expandedWarmupIndex !== this.warmupIndex
      ) {
        this.expandedWarmupIndex = this.warmupIndex;
        const ask = SAY_MORE[this.warmupIndex % SAY_MORE.length] ?? 'Tell me a bit more?';
        return chunked(`${feedback} ${ask}`.trim());
      }
      const elapsed = this.now() - this.deps.session.startedAt.getTime();
      const next = prompts[this.warmupIndex + 1];
      if (elapsed < WARMUP_DURATION_MS && next) {
        this.warmupIndex += 1;
        return chunked(`${feedback} ${next}`.trim());
      }
      // T-27: warm-up is over, switch to free dialog on a unit topic.
      this.currentPhase = 'free';
      return this.timed(
        concatStreams(feedback ? `${feedback} ` : '', () =>
          this.partnerReply(
            'The warm-up is over. Move to a relaxed chat: say a very short, natural transition (like "Okay, enough quiz questions, let\'s just chat!"). The learner has just read a model story on the current topic, so invite them to tell their own version: ask the topic as one easy question about their life.',
          ),
        ),
        'warmup_transition',
      );
    }

    if (resume && answer) {
      return this.timed(
        this.partnerReply(
          `${resume === 'done' ? 'The learner just repeated a corrected version of their answer well; start with a tiny "That\'s it!" style reaction.' : 'The learner skipped repeating a correction.'} Reply to what they meant in their answer: "${answer.text}".`,
        ),
        'partner_reply',
      );
    }

    return this.timed(this.partnerReply(), 'partner_reply');
  }

  onReplyDone(utterance: UtteranceRow): void {
    this.policy.newTurn();
    this.runInBackground(() => this.maybeSummarize());
    this.track(this.sendWordBank(utterance));
  }

  /* ---------- speaking more: short answers and the word bank ---------- */

  /** Word count of the last learner answer when it is below the short-answer threshold. */
  private lastAnswerIfShort(): number | undefined {
    const turns = this.api?.transcript() ?? [];
    const last = turns.at(-1);
    if (!last || last.speaker !== 'user') return undefined;
    const words = wordCount(this.answer?.text ?? last.text);
    return words < this.deps.config.thresholds.shortAnswerWords ? words : undefined;
  }

  /** 4 everyday chunks for answering the AI's latest question (vocabulary support). */
  private async sendWordBank(aiUtterance: UtteranceRow): Promise<void> {
    if (!aiUtterance.text.includes('?')) return;
    try {
      const unitWords = this.deps.unit.vocab
        .filter((v) => (this.tracker.hitCounts()[v.id] ?? 0) === 0)
        .map((v) => v.lemma);
      const result = await runJsonPrompt(
        this.deps.llm,
        wordBankPrompt,
        {
          level: this.deps.settings.level,
          question: aiUtterance.text,
          unitWords,
          offered: this.offeredPhrases,
        },
        { sessionId: this.deps.session.id },
      );
      if (this.ended) return;
      const phrases = result.phrases
        .map((p) => p.trim().replace(/^["“]|["”]$/g, ''))
        .filter(Boolean)
        .slice(0, 4);
      this.wordBank = { turnIndex: aiUtterance.turnIndex, phrases };
      this.offeredPhrases.push(...phrases);
      this.api?.send({ type: 'word_bank', turnIndex: aiUtterance.turnIndex, phrases });
    } catch (error) {
      this.api?.log.warn({ err: error }, 'Word bank failed');
    }
  }

  /** Marks the word bank phrases the learner used in their answer. */
  private markWordBank(utterance: UtteranceRow): void {
    if (!this.wordBank) return;
    const used = this.wordBank.phrases.filter((phrase) => usesPhrase(utterance.text, phrase));
    if (used.length > 0) {
      this.wordBankUsed += used.length;
      this.api?.send({ type: 'word_bank_status', turnIndex: this.wordBank.turnIndex, used });
    }
  }

  private track(task: Promise<void>): void {
    this.pending.add(task);
    void task.finally(() => this.pending.delete(task));
  }

  /* ---------- rolling summary (T-24) ---------- */

  private async maybeSummarize(): Promise<void> {
    if (this.summarizing || !this.api) return;
    const context = this.context();
    const turns = turnsToSummarize(
      this.api.transcript(),
      this.summarizedThroughTurn,
      context.overflowTurns,
    );
    const last = turns.at(-1);
    if (!last) return;
    this.summarizing = true;
    try {
      const summary = await runTextPrompt(
        this.deps.llm,
        rollingSummaryPrompt,
        {
          previousSummary: this.summary,
          turns: turns.map((t) => ({ speaker: t.speaker, text: t.text })),
        },
        { sessionId: this.deps.session.id },
      );
      this.summary = summary.trim();
      this.summarizedThroughTurn = last.turnIndex;
      await updateRollingSummary(this.deps.db, this.deps.session.id, this.summary, last.turnIndex);
    } finally {
      this.summarizing = false;
    }
  }

  /* ---------- user utterances: hints and targets ---------- */

  async onUserUtterance(utterance: UtteranceRow): Promise<void> {
    this.clearSilenceTimer();
    if (this.correction) {
      this.checkRepeat(utterance);
      return;
    }
    this.answer = utterance;
    this.lastCheck = null;
    this.markWordBank(utterance);
    await this.resolveActiveHints(utterance);
    await this.tracker.trackVocab(utterance);
    const previousAi = this.lastAiMessage();
    this.runInBackground(() => this.tracker.trackGrammar(utterance, previousAi));
    await this.checkAnswer(utterance, previousAi);
  }

  /* ---------- fix and repeat ---------- */

  /** Checks a real answer; on errors shows the correction (and waits for a repeat). */
  private async checkAnswer(utterance: UtteranceRow, question: string | null): Promise<void> {
    const mode = this.deps.settings.correctionMode;
    if (mode === 'off' || wordCount(utterance.text) < 2) return;
    let result: CorrectionResult;
    try {
      result = await runJsonPrompt(
        this.deps.llm,
        correctionPrompt,
        { level: this.deps.settings.level, question, utterance: utterance.text },
        { sessionId: this.deps.session.id },
      );
    } catch (error) {
      this.api?.log.warn({ err: error }, 'Correction check failed');
      return;
    }
    this.lastCheck = result;
    const corrected = result.corrected.trim();
    if (!result.needsFix || !corrected || normalize(corrected) === normalize(utterance.text))
      return;
    const natural = result.natural.trim() || corrected;
    const id = randomUUID();
    this.api?.send({
      type: 'correction',
      id,
      turnIndex: utterance.turnIndex,
      original: utterance.text,
      corrected,
      natural,
      notes: result.notes.slice(0, 2),
      mode,
    });
    if (mode === 'repeat') {
      this.correction = { id, corrected, natural, attempts: 0 };
      this.api?.send({ type: 'correction_status', id, status: 'waiting' });
    }
  }

  /** The learner tried to repeat the corrected sentence. */
  private checkRepeat(utterance: UtteranceRow): void {
    const correction = this.correction;
    if (!correction) return;
    if (isRepeatOf(utterance.text, correction)) {
      this.finishCorrection('done');
      return;
    }
    correction.attempts += 1;
    if (correction.attempts >= MAX_REPEAT_ATTEMPTS) {
      this.finishCorrection('skipped');
      return;
    }
    this.api?.send({ type: 'correction_status', id: correction.id, status: 'try_again' });
  }

  private finishCorrection(outcome: 'done' | 'skipped'): void {
    if (!this.correction) return;
    this.api?.send({ type: 'correction_status', id: this.correction.id, status: outcome });
    this.correction = null;
    this.resume = outcome;
  }

  onSkipCorrection(): void {
    if (!this.correction) return;
    this.finishCorrection('skipped');
    this.api?.continueConversation();
  }

  private takeResume(): 'done' | 'skipped' | null {
    const resume = this.resume;
    this.resume = null;
    return resume;
  }

  /** R-14: shown hints are resolved when the user's utterance ends (T-32). */
  private async resolveActiveHints(utterance: UtteranceRow): Promise<void> {
    const t = this.deps.config.thresholds;
    for (const hint of this.hintRows) {
      if (hint.status !== 'active') continue;
      const level = hint.level === 1 || hint.level === 2 ? hint.level : 3;
      const status = resolveHint({ level, text: hint.text }, utterance.text, {
        l3Used: t.hintL3UsedSimilarity,
        l3Partial: t.hintL3PartialSimilarity,
      });
      hint.status = status;
      await resolveHintRow(this.deps.db, hint.id, status, utterance.id);
      this.api?.send({ type: 'hint_status', hintId: hint.id, status });
    }
  }

  /* ---------- hint triggers (T-30, R-09, R-10) ---------- */

  private clearSilenceTimer(): void {
    if (this.silenceTimer) this.clearTimer(this.silenceTimer);
    this.silenceTimer = undefined;
  }

  /** R-09/R-10: silence in the user's turn, measured from VAD events, triggers a hint. */
  private armSilenceTimer(): void {
    this.clearSilenceTimer();
    if (this.ended || !this.api || this.correction) return;
    const turn = this.api.turnState();
    if (turn.state !== 'user_turn' || turn.replyStreaming || this.api.isUserSpeaking()) return;
    this.silenceTimer = this.setTimer(() => {
      this.silenceTimer = undefined;
      void this.trigger('silence');
    }, this.deps.settings.hintSilenceMs);
  }

  onTurnState(context: TurnContext): void {
    if (context.state === 'user_turn' && !context.replyStreaming) this.armSilenceTimer();
    else this.clearSilenceTimer();
  }

  onSpeechStart(): void {
    this.clearSilenceTimer();
  }

  onSpeechEnd(): void {
    this.armSilenceTimer();
  }

  onHintRequest(): void {
    void this.trigger('manual');
  }

  /** Generates, stores and shows the next hint (T-31). */
  async trigger(kind: HintTrigger): Promise<void> {
    const api = this.api;
    if (!api || this.ended || this.hintInFlight || this.correction) return;
    if (api.turnState().state !== 'user_turn') return;
    // R-14: never replace a hint while the user is speaking.
    if (api.isUserSpeaking()) return;
    const lastAi = this.lastAiMessage();
    if (!lastAi) return;

    this.hintInFlight = true;
    const startedAt = this.now();
    const level = this.policy.nextLevel(kind);
    try {
      const userTurns = api.transcript().filter((t) => t.speaker === 'user');
      const hint = await generateHint(this.deps.llm, {
        level,
        learnerLevel: this.deps.settings.level,
        lastAiMessage: lastAi,
        partialAnswer: api.pendingUserText(),
        targets: [
          ...this.deps.unit.grammar.map((g) => ({ id: g.id, label: g.name })),
          ...this.deps.unit.vocab.map((v) => ({ id: v.id, label: `${v.lemma} (${v.pos})` })),
        ],
        earlierHints: this.hintRows.map((h) => h.text),
        recentUtterances: userTurns.slice(-3).map((t) => t.text),
        rejectSimilarity: this.deps.config.thresholds.hintRejectSimilarity,
        sessionId: this.deps.session.id,
      });
      if (this.ended || api.turnState().state !== 'user_turn') return;
      const row = await insertHint(this.deps.db, {
        sessionId: this.deps.session.id,
        turnIndex: api.currentTurnIndex(),
        level: hint.level,
        text: hint.text,
        targetIds: hint.targetIds,
        trigger: kind,
      });
      this.hintRows.push(row);
      this.policy.record(hint.level);
      api.send({
        type: 'hint',
        hint: {
          id: row.id,
          level: hint.level,
          text: row.text,
          targetIds: row.targetIds,
          turnIndex: row.turnIndex,
        },
      });
      api.log.info({ level, kind, latencyMs: this.now() - startedAt }, 'hint shown');
    } catch (error) {
      api.log.warn({ err: error }, 'Hint generation failed');
    } finally {
      this.hintInFlight = false;
      // Next silence escalates (R-11).
      this.armSilenceTimer();
    }
  }

  /* ---------- lifecycle ---------- */

  private runInBackground(task: () => Promise<void>): void {
    this.background = this.background.then(task).catch((error: unknown) => {
      this.api?.log.warn({ err: error }, 'Background task failed');
    });
  }

  /** Resolves when background work (grammar detection, summaries) is done. */
  settled(): Promise<void> {
    return this.background;
  }

  async onEnd(): Promise<void> {
    this.ended = true;
    this.clearSilenceTimer();
    await Promise.all([...this.pending]);
    await this.background;
  }
}
