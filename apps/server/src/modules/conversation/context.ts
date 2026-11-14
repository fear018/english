import type { Level, UnitDetail } from '@engt/shared';
import type { RecurringError } from '../../db/schema/index.js';
import type { TranscriptTurn } from '../sessions/live-session.js';

/** Rough token estimate (≈4 characters per token in English). */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export interface ContextInput {
  unit: UnitDetail;
  level: Level;
  cohostStyle: string;
  /** Session hit counts per target id. */
  hitCounts: Record<string, number>;
  recurringErrors: RecurringError[];
  rollingSummary: string | null;
  summarizedThroughTurn: number;
  turns: TranscriptTurn[];
  hintsShown: string[];
  /** Token budget for verbatim recent turns. */
  verbatimBudget?: number;
}

export interface ConversationContext {
  level: Level;
  cohostStyle: string;
  unitTitle: string;
  topics: string[];
  grammar: { id: string; name: string; description: string; hits: number }[];
  /** Unused words first, so the partner steers toward them. */
  vocab: { id: string; lemma: string; pos: string; hits: number }[];
  recurringErrors: { category: string; example: string | null }[];
  summary: string | null;
  recentTurns: TranscriptTurn[];
  /** Unsummarized turns that did not fit the verbatim window (trigger a summary, T-24). */
  overflowTurns: TranscriptTurn[];
  hintsShown: string[];
  /** Every question the AI already asked (R-04). */
  askedQuestions: string[];
}

export const DEFAULT_VERBATIM_BUDGET = 1500;

/** Question sentences in a text ("...?"). */
export function extractQuestions(text: string): string[] {
  return (text.match(/[^.!?]*\?/g) ?? []).map((q) => q.trim()).filter((q) => q.length > 3);
}

/** Builds a compact, relevant prompt context (T-23). Pure. */
export function buildConversationContext(input: ContextInput): ConversationContext {
  const budget = input.verbatimBudget ?? DEFAULT_VERBATIM_BUDGET;
  const unsummarized = input.turns.filter((t) => t.turnIndex > input.summarizedThroughTurn);

  const recentTurns: TranscriptTurn[] = [];
  let used = 0;
  for (let i = unsummarized.length - 1; i >= 0; i--) {
    const turn = unsummarized[i];
    if (!turn) continue;
    const cost = estimateTokens(turn.text) + 4;
    // Always keep the latest turn, even if it alone exceeds the budget.
    if (recentTurns.length > 0 && used + cost > budget) break;
    recentTurns.unshift(turn);
    used += cost;
  }
  const overflowTurns = unsummarized.slice(0, unsummarized.length - recentTurns.length);

  const grammar = input.unit.grammar.map((g) => ({
    id: g.id,
    name: g.name,
    description: g.description,
    hits: input.hitCounts[g.id] ?? 0,
  }));
  const vocab = input.unit.vocab
    .map((v) => ({ id: v.id, lemma: v.lemma, pos: v.pos, hits: input.hitCounts[v.id] ?? 0 }))
    .sort((a, b) => Number(a.hits > 0) - Number(b.hits > 0));

  const askedQuestions = [
    ...new Set(
      input.turns.filter((t) => t.speaker === 'ai').flatMap((t) => extractQuestions(t.text)),
    ),
  ];

  return {
    level: input.level,
    cohostStyle: input.cohostStyle,
    unitTitle: input.unit.title,
    topics: input.unit.conversationTopics,
    grammar,
    vocab,
    recurringErrors: input.recurringErrors.slice(0, 3).map((e) => ({
      category: e.category,
      example: e.examples[0] ? `${e.examples[0].original} → ${e.examples[0].corrected}` : null,
    })),
    summary: input.rollingSummary,
    recentTurns,
    overflowTurns,
    hintsShown: input.hintsShown.slice(-10),
    askedQuestions,
  };
}

/** Rolling summary policy (T-24): every 6 turns, or when the verbatim window overflows. */
export function turnsToSummarize(
  turns: TranscriptTurn[],
  summarizedThroughTurn: number,
  overflowTurns: TranscriptTurn[],
  options: { every: number; keepRecent: number } = { every: 6, keepRecent: 4 },
): TranscriptTurn[] {
  if (overflowTurns.length > 0) return overflowTurns;
  const unsummarized = turns.filter((t) => t.turnIndex > summarizedThroughTurn);
  if (unsummarized.length < options.every + options.keepRecent) return [];
  return unsummarized.slice(0, unsummarized.length - options.keepRecent);
}
