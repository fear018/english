import type { CueCard } from '@engt/shared';
import {
  STOPWORDS,
  findPhrase,
  lemmaCandidates,
  lemmatize,
  sameLemma,
  tokenSetContainment,
  tokenize,
  wordCount,
} from '../../lib/text.js';

/** Share of a point's content words that must appear in the talk for the point to count. */
export const POINT_COVERED_CONTAINMENT = 0.5;

export interface MonologueUtterance {
  text: string;
  startMs: number | null;
  endMs: number | null;
}

export interface MonologueStats {
  words: number;
  speakingMs: number;
}

/** Common verbs and adverbs in card points that say nothing about the content on their own. */
const WEAK_WORDS = new Set([
  'usually',
  'often',
  'always',
  'sometimes',
  'really',
  'get',
  'go',
  'do',
  'make',
  'thing',
  'like',
  'think',
]);
const PARTICLES = new Set(['up', 'out', 'off', 'back', 'down', 'around', 'away', 'over']);

/**
 * Key words of a point: content lemmas without weak words, but a weak verb with a particle stays
 * as a phrase ("get up" matters in "what time you get up", "get" alone does not).
 */
export function pointKeys(point: string): string[][] {
  const tokens = tokenize(point);
  const keys: string[][] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i] ?? '';
    const next = tokens[i + 1];
    const lemma = lemmatize(token);
    if (WEAK_WORDS.has(lemma) && next !== undefined && PARTICLES.has(next)) {
      keys.push([token, next]);
      i += 1;
      continue;
    }
    if (STOPWORDS.has(token) || STOPWORDS.has(lemma) || WEAK_WORDS.has(lemma)) continue;
    keys.push([token]);
  }
  return keys;
}

/** Indexes of the card points the talk already covers (approximate, by shared key words). */
export function coveredPoints(card: CueCard, text: string): number[] {
  if (!text.trim()) return [];
  const sequence = tokenize(text).map(lemmaCandidates);
  const covered: number[] = [];
  card.points.forEach((point, index) => {
    const keys = pointKeys(point);
    const score =
      keys.length > 0
        ? keys.filter(
            (key) => findPhrase(sequence, key.map(lemmaCandidates), 2, sameLemma) !== null,
          ).length / keys.length
        : tokenSetContainment(point, text);
    if (score >= POINT_COVERED_CONTAINMENT) covered.push(index);
  });
  return covered;
}

/** Words and speaking time (sum of utterance durations from STT timestamps). */
export function monologueStats(utterances: MonologueUtterance[]): MonologueStats {
  let words = 0;
  let speakingMs = 0;
  for (const u of utterances) {
    words += wordCount(u.text);
    if (u.startMs !== null && u.endMs !== null && u.endMs > u.startMs) {
      speakingMs += u.endMs - u.startMs;
    }
  }
  return { words, speakingMs };
}

/** "and explain why you like it." → "explain why you like it" */
export function closingTask(closing: string): string {
  return closing
    .trim()
    .replace(/^and\s+/i, '')
    .replace(/[.!]+$/, '');
}

const GENERIC_NUDGES = [
  'Keep going! Maybe add a small example, like one day you remember.',
  'Nice! How did it make you feel?',
  "You're doing great. What else? Maybe who you were with.",
];

/**
 * The next nudge on a pause: the first point not covered yet, then the closing task,
 * then generic prompts to add examples and feelings.
 */
export function nextNudge(
  card: CueCard,
  covered: number[],
  state: { closingNudged: boolean; genericIndex: number },
): { text: string; closingNudged: boolean; genericIndex: number } {
  const point = card.points.find((_, index) => !covered.includes(index));
  if (point !== undefined) {
    return { ...state, text: `Maybe talk about ${point.replace(/[.!]+$/, '')}.` };
  }
  if (!state.closingNudged) {
    return { ...state, closingNudged: true, text: `Now maybe ${closingTask(card.closing)}.` };
  }
  const text = GENERIC_NUDGES[state.genericIndex % GENERIC_NUDGES.length] ?? GENERIC_NUDGES[0];
  return {
    closingNudged: true,
    genericIndex: state.genericIndex + 1,
    text: text ?? 'Keep going!',
  };
}

/**
 * After a nudge the learner stayed silent again: end the talk once it ran long enough,
 * otherwise nudge once more.
 */
export function shouldEndOnSilence(
  elapsedMs: number,
  minSeconds: number,
  silentNudges: number,
): boolean {
  return elapsedMs >= minSeconds * 1000 && silentNudges >= 1;
}

/** The session's cue card (the session topic is the card title). */
export function cardForTopic(cards: CueCard[], topic: string | null): CueCard | null {
  if (!topic) return null;
  return cards.find((card) => card.title === topic) ?? null;
}

export interface CardCandidate {
  unitId: string;
  title: string;
}

/**
 * Random card mode: a random card from the unlocked units, skipping cards used in recent sessions
 * (all cards are allowed again once every one was used recently).
 */
export function pickRandomCard(
  candidates: CardCandidate[],
  recentTitles: string[],
  random: () => number = Math.random,
): CardCandidate | null {
  const recent = new Set(recentTitles);
  const fresh = candidates.filter((c) => !recent.has(c.title));
  const pool = fresh.length > 0 ? fresh : candidates;
  if (pool.length === 0) return null;
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))] ?? null;
}
