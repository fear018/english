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
      monologueWords: 0,
      monologueMs: 0,
      estimatedBand: null,
    });
  });

  it('counts the Part 2 talk separately from answers', () => {
    const values = computeSessionMetrics({
      userUtterances: [
        { text: 'I get up at seven.', startMs: 0, endMs: 2000, words: null, phase: 'warmup' },
        {
          text: 'So my weekday starts really early, I get up at six.',
          startMs: 3000,
          endMs: 7000,
          words: null,
          phase: 'monologue',
        },
        {
          text: 'Then I take the bus.',
          startMs: 8000,
          endMs: 9500,
          words: null,
          phase: 'monologue',
        },
        {
          text: 'Yeah I think so.',
          startMs: 10000,
          endMs: 11000,
          words: null,
          phase: 'discussion',
        },
      ],
      errorCount: 0,
      hintLevels: [],
      grammarUsages: [],
      estimatedBand: 5.5,
    });
    expect(values.monologueWords).toBe(16);
    expect(values.monologueMs).toBe(5500);
    expect(values.avgAnswerWords).toBe(4.5);
    expect(values.longestAnswerWords).toBe(5);
    expect(values.estimatedBand).toBe(5.5);
  });
});
