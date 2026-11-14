/** Thresholds from R-30 (config values). */
export interface CompletionRules {
  grammarCorrectMin: number;
  vocabCoverageMin: number;
  practiceSessionsMin: number;
}

export interface UnitCompletionInput {
  grammarTargetIds: string[];
  vocabTargetIds: string[];
  /** Correct uses per grammar target id across the unit's sessions. */
  grammarCorrect: Record<string, number>;
  /** Vocab target ids used at least once. */
  vocabUsed: Iterable<string>;
  practiceSessions: number;
}

export interface UnitCompletionResult {
  complete: boolean;
  grammarMet: boolean;
  vocabCoverage: number;
  vocabMet: boolean;
  sessionsMet: boolean;
}

/** R-30: every grammar target correct >= N times, vocab coverage >= X, sessions >= M. */
export function evaluateUnitCompletion(
  input: UnitCompletionInput,
  rules: CompletionRules,
): UnitCompletionResult {
  const grammarMet = input.grammarTargetIds.every(
    (id) => (input.grammarCorrect[id] ?? 0) >= rules.grammarCorrectMin,
  );
  const vocabIds = new Set(input.vocabTargetIds);
  const used = new Set([...input.vocabUsed].filter((id) => vocabIds.has(id)));
  const vocabCoverage = vocabIds.size === 0 ? 1 : used.size / vocabIds.size;
  const vocabMet = vocabCoverage >= rules.vocabCoverageMin - 1e-9;
  const sessionsMet = input.practiceSessions >= rules.practiceSessionsMin;
  return {
    complete: grammarMet && vocabMet && sessionsMet,
    grammarMet,
    vocabCoverage,
    vocabMet,
    sessionsMet,
  };
}

export interface UnitOrderEntry {
  id: string;
  order: number;
  status: 'locked' | 'active' | 'completed';
}

/** R-31: the unit to unlock after `completedId` completes (next locked unit by order), or null. */
export function nextUnitToUnlock(
  unitsInAnyOrder: UnitOrderEntry[],
  completedId: string,
): string | null {
  const sorted = [...unitsInAnyOrder].sort((a, b) => a.order - b.order);
  const index = sorted.findIndex((u) => u.id === completedId);
  if (index === -1) return null;
  const next = sorted.slice(index + 1).find((u) => u.status !== 'completed');
  return next && next.status === 'locked' ? next.id : null;
}
