import { lemmas, tokenize } from '../../lib/text.js';
import { MONOLOGUE_PHASES } from '../ielts/band.js';

export interface MetricsInput {
  userUtterances: {
    text: string;
    startMs: number | null;
    endMs: number | null;
    words: { start: number; end: number }[] | null;
    /** Session phase (practice): Part 2 talk utterances are counted separately. */
    phase?: string | null;
  }[];
  errorCount: number;
  hintLevels: number[];
  grammarUsages: { correct: boolean }[];
  /** Overall IELTS-style estimate from the analysis, when there is one. */
  estimatedBand?: number | null;
}

export interface SessionMetricsValues {
  speakingMs: number;
  words: number;
  wpm: number;
  uniqueLemmas: number;
  errorsPer100: number;
  l3Share: number;
  targetAccuracy: number | null;
  avgAnswerWords: number;
  longestAnswerWords: number;
  monologueWords: number;
  monologueMs: number;
  estimatedBand: number | null;
}

/** Speaking time of one utterance: STT segment span, else word span, else 0. */
function utteranceMs(u: MetricsInput['userUtterances'][number]): number {
  if (u.startMs !== null && u.endMs !== null && u.endMs > u.startMs) return u.endMs - u.startMs;
  const first = u.words?.[0];
  const last = u.words?.at(-1);
  if (first && last && last.end > first.start) return last.end - first.start;
  return 0;
}

const round = (value: number, digits = 1) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

/** Session metrics (T-37). Pure. */
export function computeSessionMetrics(input: MetricsInput): SessionMetricsValues {
  const speakingMs = input.userUtterances.reduce((sum, u) => sum + utteranceMs(u), 0);
  const allText = input.userUtterances.map((u) => u.text).join(' ');
  const words = tokenize(allText).length;
  const uniqueLemmas = new Set(lemmas(allText)).size;
  const wpm = speakingMs > 0 ? round(words / (speakingMs / 60000)) : 0;
  const errorsPer100 = words > 0 ? round((input.errorCount / words) * 100) : 0;
  const l3 = input.hintLevels.filter((level) => level === 3).length;
  const l3Share = input.hintLevels.length > 0 ? round(l3 / input.hintLevels.length, 3) : 0;
  const correct = input.grammarUsages.filter((u) => u.correct).length;
  const targetAccuracy =
    input.grammarUsages.length > 0 ? round(correct / input.grammarUsages.length, 3) : null;
  // Answers = dialog turns; the Part 2 talk is one long monologue split by pauses.
  const monologue = input.userUtterances.filter((u) => MONOLOGUE_PHASES.has(u.phase ?? ''));
  const answerWords = input.userUtterances
    .filter((u) => !MONOLOGUE_PHASES.has(u.phase ?? ''))
    .map((u) => tokenize(u.text).length)
    .filter((n) => n > 0);
  const avgAnswerWords =
    answerWords.length > 0 ? round(answerWords.reduce((a, b) => a + b, 0) / answerWords.length) : 0;
  const longestAnswerWords = answerWords.length > 0 ? Math.max(...answerWords) : 0;
  return {
    speakingMs,
    words,
    wpm,
    uniqueLemmas,
    errorsPer100,
    l3Share,
    targetAccuracy,
    avgAnswerWords,
    longestAnswerWords,
    monologueWords: monologue.reduce((sum, u) => sum + tokenize(u.text).length, 0),
    monologueMs: monologue.reduce((sum, u) => sum + utteranceMs(u), 0),
    estimatedBand: input.estimatedBand ?? null,
  };
}
