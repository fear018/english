import { randomUUID } from 'node:crypto';
import type { CueCard, Settings, SessionPhase, UnitDetail } from '@engt/shared';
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
import {
  coveredPoints,
  monologueStats,
  nextNudge,
  shouldEndOnSilence,
  type MonologueUtterance,
} from '../../ielts/monologue.js';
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
  /** Session topic (rotates per session): the Part 2 cue card title. */
  topic: string;
  /** The session's Part 2 cue card; null for units without cards (warm-up, then discussion). */
  card: CueCard | null;
  /** Story retelling session: no warm-up; the card lists the story's main points. */
  story?: { title: string; questions: string[] };
  /** Returns CEFR words above the allowed level in a text, or null when no word list is loaded. */
  findHardWords: ((text: string, maxLevel: CefrLevel) => Promise<string[]>) | null;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => NodeJS.Timeout;
  clearTimer?: (timer: NodeJS.Timeout) => void;
}

/** Words more than one level above the learner are too hard (T-25). */
const MAX_WORD_LEVEL: Record<'B1' | 'B2', CefrLevel> = { B1: 'B2', B2: 'C1' };

/** Phases where the AI talks with the learner (hints, word bank and corrections apply). */
const DIALOG_PHASES: SessionPhase[] = ['warmup', 'discussion'];

interface MonologueState {
  startedAt: number;
  utterances: MonologueUtterance[];
  covered: number[];
  closingNudged: boolean;
  genericIndex: number;
  /** Nudges in a row that got no speech. */
  silentNudges: number;
  /** End was requested while the learner was still mid-sentence. */
  endRequested: boolean;
}

/**
 * Practice mode, shaped like IELTS Speaking in a relaxed, conversational way:
 * Part 1 warm-up questions with one-line feedback → Part 2 cue card (prep, then a 1–2 minute talk
 * with no AI replies, only nudges on pauses) → Part 3 discussion (broader questions, opinions).
 * Tiered hints on silence or request, live target tracking and fix-and-repeat in Parts 1 and 3.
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
  private monologue: MonologueState | null = null;
  private cardSent = false;
  /** The next reply reacts to the Part 2 talk and opens the discussion. */
  private reactionPending = false;
  private prepTimer: NodeJS.Timeout | undefined;
  private speakTimer: NodeJS.Timeout | undefined;
  private nudgeTimer: NodeJS.Timeout | undefined;
  private endFallbackTimer: NodeJS.Timeout | undefined;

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
      // Resumed session: past the warm-up → discussion (an unfinished talk is not restarted).
      const later = api
        .transcript()
        .some((t) => t.phase === 'cue_card' || t.phase === 'monologue' || t.phase === 'discussion');
      const prompts = this.deps.unit.warmupPrompts.length;
      this.warmupIndex = Math.min(aiTurns - 1, prompts - 1);
      this.currentPhase = later ? 'discussion' : 'warmup';
      this.cardSent = later;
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
    const questions = this.deps.story?.questions ?? this.deps.unit.discussionQuestions;
    const input: PartnerReplyInput = {
      context: this.context(),
      topic: this.deps.topic,
      ...(instruction ? { instruction } : {}),
      ...(short !== undefined ? { shortAnswerWords: short } : {}),
      ...(this.currentPhase === 'discussion' && questions.length > 0
        ? { discussion: { cardTitle: this.deps.card?.title ?? this.deps.topic, questions } }
        : {}),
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
      if (this.deps.story || !first) return this.toPart2('Hey!');
      return chunked(
        `Hey! Quick warm-up first, a few easy questions about ${unitTopic(this.deps.unit.title)}. So, ${lowerFirst(first)}`,
      );
    }

    // Fix and repeat: wait until the learner repeated (or skipped) the corrected sentence.
    if (this.correction) return null;
    // Part 2: the AI stays quiet while the learner prepares and talks.
    if (this.currentPhase === 'cue_card' || this.currentPhase === 'monologue') return null;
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
      return this.toPart2(feedback);
    }

    if (this.reactionPending) {
      this.reactionPending = false;
      const talk = this.monologueText();
      return this.timed(
        this.partnerReply(
          `${this.deps.story ? `The learner just retold the story "${this.deps.story.title}" in their own words.` : `The learner just finished their Part 2 talk on "${this.deps.card?.title ?? this.deps.topic}".`} What they said: "${talk || '(almost nothing)'}". React warmly in one or two short sentences to one specific thing they said (no score, no corrections, no "great job" clichés). Then start the discussion with the first broad, easy question.`,
        ),
        'discussion_start',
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

  /** Warm-up is over: hand over the cue card (or go straight to the discussion without one). */
  private toPart2(feedback: string): AsyncIterable<string> {
    if (!this.deps.card) {
      this.currentPhase = 'discussion';
      return this.timed(
        concatStreams(feedback ? `${feedback} ` : '', () =>
          this.partnerReply(
            'The warm-up is over. Say a very short, natural transition (like "Okay, enough quick questions, let\'s just chat!"), then ask the topic as one easy question about their life.',
          ),
        ),
        'warmup_transition',
      );
    }
    this.currentPhase = 'cue_card';
    const t = this.deps.config.thresholds;
    if (this.deps.story) {
      return chunked(
        `Hey! Let's see how much you remember of "${this.deps.story.title}". Here are the main points: take a few seconds, then tell the story in your own words. I'll just listen.`,
      );
    }
    const minutes = Math.round(t.monologueSpeakSeconds / 60);
    return chunked(
      `${feedback} Okay, that's the warm-up! Now the main part: here's your card. Take a minute to think, then talk about it for up to ${minutes === 1 ? 'a minute' : `${minutes} minutes`}. I'll just listen and won't interrupt.`.trim(),
    );
  }

  onReplyDone(utterance: UtteranceRow): void {
    this.policy.newTurn();
    if (this.currentPhase === 'cue_card' && !this.cardSent) {
      this.sendCueCard();
      return;
    }
    this.runInBackground(() => this.maybeSummarize());
    if (DIALOG_PHASES.includes(this.currentPhase)) this.track(this.sendWordBank(utterance));
  }

  /* ---------- Part 2: cue card and monologue ---------- */

  private sendCueCard(): void {
    const card = this.deps.card;
    if (!card || !this.api) return;
    const t = this.deps.config.thresholds;
    this.cardSent = true;
    this.api.send({
      type: 'cue_card',
      title: card.title,
      points: card.points,
      closing: card.closing,
      prepSeconds: this.deps.story ? t.storyPrepSeconds : t.monologuePrepSeconds,
      speakSeconds: t.monologueSpeakSeconds,
    });
    this.prepTimer = this.setTimer(
      () => {
        this.prepTimer = undefined;
        this.startMonologue();
      },
      (this.deps.story ? t.storyPrepSeconds : t.monologuePrepSeconds) * 1000,
    );
  }

  onStartMonologue(): void {
    this.startMonologue();
  }

  onEndMonologue(): void {
    this.requestMonologueEnd();
  }

  private startMonologue(): void {
    if (this.ended || this.currentPhase !== 'cue_card' || !this.deps.card) return;
    this.clear('prepTimer');
    this.currentPhase = 'monologue';
    this.monologue = {
      startedAt: this.now(),
      utterances: [],
      covered: [],
      closingNudged: false,
      genericIndex: 0,
      silentNudges: 0,
      endRequested: false,
    };
    this.sendMonologue('started', null);
    this.speakTimer = this.setTimer(() => {
      this.speakTimer = undefined;
      this.requestMonologueEnd();
    }, this.deps.config.thresholds.monologueSpeakSeconds * 1000);
    if (!this.api?.isUserSpeaking()) this.armNudgeTimer();
  }

  private sendMonologue(status: 'started' | 'progress' | 'nudge' | 'done', text: string | null) {
    const m = this.monologue;
    const stats = monologueStats(m?.utterances ?? []);
    this.api?.send({
      type: 'monologue',
      status,
      text,
      covered: m?.covered ?? [],
      words: stats.words,
      speakingMs: stats.speakingMs,
    });
  }

  private monologueText(): string {
    return (this.monologue?.utterances ?? []).map((u) => u.text).join(' ');
  }

  private addMonologueUtterance(utterance: UtteranceRow): void {
    const m = this.monologue;
    const card = this.deps.card;
    if (!m || !card) return;
    m.utterances.push({ text: utterance.text, startMs: utterance.startMs, endMs: utterance.endMs });
    m.silentNudges = 0;
    m.covered = coveredPoints(card, this.monologueText());
    if (m.endRequested) {
      this.finishMonologue();
      return;
    }
    this.sendMonologue('progress', null);
  }

  private armNudgeTimer(): void {
    this.clear('nudgeTimer');
    if (this.ended || this.currentPhase !== 'monologue') return;
    this.nudgeTimer = this.setTimer(() => {
      this.nudgeTimer = undefined;
      this.onMonologueSilence();
    }, this.deps.config.thresholds.monologueNudgeMs);
  }

  private onMonologueSilence(): void {
    const m = this.monologue;
    const card = this.deps.card;
    if (!m || !card || this.currentPhase !== 'monologue' || this.api?.isUserSpeaking()) return;
    const elapsed = this.now() - m.startedAt;
    if (
      shouldEndOnSilence(elapsed, this.deps.config.thresholds.monologueMinSeconds, m.silentNudges)
    ) {
      this.requestMonologueEnd();
      return;
    }
    const nudge = nextNudge(card, m.covered, m);
    m.closingNudged = nudge.closingNudged;
    m.genericIndex = nudge.genericIndex;
    m.silentNudges += 1;
    this.sendMonologue('nudge', nudge.text);
    this.armNudgeTimer();
  }

  /** Ends the talk now, or after the sentence in progress reaches STT. */
  private requestMonologueEnd(): void {
    const m = this.monologue;
    if (!m || this.currentPhase !== 'monologue' || m.endRequested) return;
    if (this.api && (this.api.pendingUserText() || this.api.isUserSpeaking())) {
      m.endRequested = true;
      this.clear('nudgeTimer');
      this.clear('speakTimer');
      // Safety net if STT never closes the utterance.
      this.endFallbackTimer = this.setTimer(() => {
        this.endFallbackTimer = undefined;
        if (this.currentPhase === 'monologue') {
          this.finishMonologue();
          this.api?.continueConversation();
        }
      }, 5000);
      return;
    }
    this.finishMonologue();
    this.api?.continueConversation();
  }

  /** Part 2 → Part 3. The next reply reacts to the talk and asks the first discussion question. */
  private finishMonologue(): void {
    for (const timer of ['prepTimer', 'speakTimer', 'nudgeTimer', 'endFallbackTimer'] as const) {
      this.clear(timer);
    }
    this.currentPhase = 'discussion';
    this.reactionPending = true;
    this.sendMonologue('done', null);
  }

  private clear(name: 'prepTimer' | 'speakTimer' | 'nudgeTimer' | 'endFallbackTimer'): void {
    const timer = this[name];
    if (timer) this.clearTimer(timer);
    this[name] = undefined;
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
    if (this.currentPhase === 'cue_card' && this.cardSent) this.startMonologue();
    if (this.currentPhase === 'monologue') {
      // Part 2 talk: no corrections or hints, only vocabulary/grammar tracking.
      this.addMonologueUtterance(utterance);
      await this.tracker.trackVocab(utterance);
      this.runInBackground(() =>
        this.tracker.trackGrammar(utterance, this.deps.card?.title ?? null),
      );
      return;
    }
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
    if (!DIALOG_PHASES.includes(this.currentPhase)) return;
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
    // Talking during the preparation minute starts the Part 2 talk.
    if (this.currentPhase === 'cue_card' && this.cardSent) this.startMonologue();
    if (this.currentPhase === 'monologue') {
      this.clear('nudgeTimer');
      if (this.monologue) this.monologue.silentNudges = 0;
    }
  }

  onSpeechEnd(): void {
    if (this.currentPhase === 'monologue') {
      if (!this.monologue?.endRequested) this.armNudgeTimer();
      return;
    }
    this.armSilenceTimer();
  }

  onHintRequest(): void {
    void this.trigger('manual');
  }

  /** Generates, stores and shows the next hint (T-31). */
  async trigger(kind: HintTrigger): Promise<void> {
    const api = this.api;
    if (!api || this.ended || this.hintInFlight || this.correction) return;
    if (!DIALOG_PHASES.includes(this.currentPhase)) return;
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
    for (const timer of ['prepTimer', 'speakTimer', 'nudgeTimer', 'endFallbackTimer'] as const) {
      this.clear(timer);
    }
    await Promise.all([...this.pending]);
    await this.background;
  }
}
