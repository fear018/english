import type { ProgressPoint } from '@engt/shared';
import { describe, expect, it } from 'vitest';
import { buildRows, hasSeries, improvement } from './series';

const metrics = {
  speakingMs: 1,
  words: 1,
  wpm: 80,
  uniqueLemmas: 40,
  errorsPer100: 5,
  l3Share: 0.2,
  targetAccuracy: null,
  avgAnswerWords: 8,
  longestAnswerWords: 20,
  monologueWords: 0,
  monologueMs: 0,
  estimatedBand: 5.5,
};

const points: ProgressPoint[] = [
  { sessionId: 'a', mode: 'practice', startedAt: '2026-11-10T10:00:00Z', unitTitle: 'U1', metrics },
  {
    sessionId: 'b',
    mode: 'vlog_record',
    startedAt: '2026-11-11T10:00:00Z',
    unitTitle: 'U1',
    metrics: { ...metrics, wpm: 95 },
  },
];

describe('buildRows', () => {
  it('shows a missing Part 2 talk as a gap', () => {
    const rows = buildRows(
      [
        points[0] as ProgressPoint,
        {
          ...(points[0] as ProgressPoint),
          sessionId: 'c',
          metrics: { ...metrics, monologueWords: 140 },
        },
      ],
      'monologueWords',
    );
    expect(rows.map((r) => r.practice)).toEqual([null, 140]);
  });

  it('puts each value in the column of its mode', () => {
    const rows = buildRows(points, 'wpm');
    expect(rows.map((r) => [r.label, r.practice, r.vlog])).toEqual([
      ['#1', 80, null],
      ['#2', null, 95],
    ]);
    expect(hasSeries(rows, 'vlog')).toBe(true);
  });

  it('keeps null metrics as gaps', () => {
    expect(
      buildRows(points, 'targetAccuracy').every((r) => r.practice === null && r.vlog === null),
    ).toBe(true);
  });
});

describe('improvement', () => {
  it('is positive when the metric got better', () => {
    expect(improvement(80, 95, false)).toBe(15);
    expect(improvement(6, 4, true)).toBe(2);
    expect(improvement(null, 4, true)).toBeNull();
  });
});
