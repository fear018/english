import { describe, expect, it } from 'vitest';
import { b1Plus, toShareRows } from './cefr';

describe('toShareRows', () => {
  it('turns band counts into shares of listed words', () => {
    const [row] = toShareRows([
      {
        sessionId: 's',
        startedAt: '2026-11-10T10:00:00Z',
        mode: 'practice',
        bands: { 'A1-A2': 6, B1: 2, B2: 1, 'C1-C2': 1 },
        unlisted: 5,
      },
    ]);
    expect(row).toMatchObject({
      listed: 10,
      'A1-A2': 60,
      B1: 20,
      B2: 10,
      'C1-C2': 10,
      label: '#1',
    });
    expect(row && b1Plus(row)).toBe(40);
  });

  it('handles sessions without listed words', () => {
    const [row] = toShareRows([
      {
        sessionId: 's',
        startedAt: '2026-11-10T10:00:00Z',
        mode: 'vlog_record',
        bands: { 'A1-A2': 0, B1: 0, B2: 0, 'C1-C2': 0 },
        unlisted: 3,
      },
    ]);
    expect(row?.B1).toBe(0);
  });
});
