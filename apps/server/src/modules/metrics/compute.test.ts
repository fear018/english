import { describe, expect, it } from 'vitest';
import { computeSessionMetrics } from './compute.js';

describe('computeSessionMetrics (T-37)', () => {
  it('computes speaking time, words, WPM, lemmas and rates from a fixture transcript', () => {
    const metrics = computeSessionMetrics({
      userUtterances: [
        // 10 words in 4 s
        {
          text: 'Um, I usually get up at seven and I go jogging.',
          startMs: 0,
          endMs: 4000,
          words: null,
        },
        // 6 words in 2 s via word timestamps
        {
          text: 'Then I went to work.',
          startMs: null,
          endMs: null,
          words: [
            { start: 10000, end: 10500 },
            { start: 11500, end: 12000 },
          ],
        },
      ],
      errorCount: 2,
      hintLevels: [1, 2, 3, 3],
      grammarUsages: [{ correct: true }, { correct: true }, { correct: false }],
    });
    expect(metrics.speakingMs).toBe(6000);
    expect(metrics.words).toBe(15); // fillers excluded
    expect(metrics.wpm).toBe(150);
    expect(metrics.uniqueLemmas).toBe(12); // i, usually, get, up, at, seven, and, go, jog, then, work, to
    expect(metrics.errorsPer100).toBeCloseTo(13.3);
    expect(metrics.l3Share).toBe(0.5);
    expect(metrics.targetAccuracy).toBeCloseTo(0.667);
    expect(metrics.avgAnswerWords).toBe(7.5); // 10 and 5 words
    expect(metrics.longestAnswerWords).toBe(10);
  });

  it('handles an empty session', () => {
    expect(
      computeSessionMetrics({
        userUtterances: [],
        errorCount: 0,
        hintLevels: [],
        grammarUsages: [],
      }),
    ).toEqual({
      speakingMs: 0,
      words: 0,
      wpm: 0,
      uniqueLemmas: 0,
      errorsPer100: 0,
      l3Share: 0,
      targetAccuracy: null,
      avgAnswerWords: 0,
      longestAnswerWords: 0,
    });
  });
});
