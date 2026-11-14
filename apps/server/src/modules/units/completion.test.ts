import { describe, expect, it } from 'vitest';
import { evaluateUnitCompletion, nextUnitToUnlock } from './completion.js';

const rules = { grammarCorrectMin: 5, vocabCoverageMin: 0.7, practiceSessionsMin: 3 };
const vocab = Array.from({ length: 10 }, (_, i) => `v${i}`);

function input(overrides: Partial<Parameters<typeof evaluateUnitCompletion>[0]> = {}) {
  return {
    grammarTargetIds: ['g1', 'g2'],
    vocabTargetIds: vocab,
    grammarCorrect: { g1: 5, g2: 6 },
    vocabUsed: vocab.slice(0, 7),
    practiceSessions: 3,
    ...overrides,
  };
}

describe('evaluateUnitCompletion (R-30)', () => {
  it('completes when all three conditions are met exactly', () => {
    const result = evaluateUnitCompletion(input(), rules);
    expect(result).toEqual({
      complete: true,
      grammarMet: true,
      vocabCoverage: 0.7,
      vocabMet: true,
      sessionsMet: true,
    });
  });

  it('requires every grammar target to reach the minimum', () => {
    const result = evaluateUnitCompletion(input({ grammarCorrect: { g1: 9 } }), rules);
    expect(result.grammarMet).toBe(false);
    expect(result.complete).toBe(false);
  });

  it('requires 70% vocab coverage', () => {
    const result = evaluateUnitCompletion(input({ vocabUsed: vocab.slice(0, 6) }), rules);
    expect(result.vocabCoverage).toBeCloseTo(0.6);
    expect(result.complete).toBe(false);
  });

  it('ignores used ids that are not unit targets', () => {
    const result = evaluateUnitCompletion(
      input({ vocabUsed: [...vocab.slice(0, 6), 'other-unit-word'] }),
      rules,
    );
    expect(result.vocabMet).toBe(false);
  });

  it('requires at least 3 practice sessions', () => {
    expect(evaluateUnitCompletion(input({ practiceSessions: 2 }), rules).complete).toBe(false);
  });
});

describe('nextUnitToUnlock (R-31)', () => {
  const units = [
    { id: 'c', order: 3, status: 'locked' as const },
    { id: 'a', order: 1, status: 'completed' as const },
    { id: 'b', order: 2, status: 'locked' as const },
  ];

  it('unlocks the next locked unit by order', () => {
    expect(nextUnitToUnlock(units, 'a')).toBe('b');
  });

  it('returns null for the last unit or unknown ids', () => {
    expect(nextUnitToUnlock(units, 'c')).toBeNull();
    expect(nextUnitToUnlock(units, 'zzz')).toBeNull();
  });

  it('does not unlock when the next unit is already active', () => {
    expect(
      nextUnitToUnlock(
        [
          { id: 'a', order: 1, status: 'completed' },
          { id: 'b', order: 2, status: 'active' },
        ],
        'a',
      ),
    ).toBeNull();
  });
});
