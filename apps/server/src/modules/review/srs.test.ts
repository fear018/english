import { describe, expect, it } from 'vitest';
import { schedule, type CardState, type Grade } from './srs.js';

const fresh: CardState = { ease: 2.5, intervalDays: 0, reps: 0, lapses: 0 };
const now = new Date('2026-11-15T10:00:00Z');
const days = (d: Date) => Math.round((d.getTime() - now.getTime()) / 86_400_000);

function run(grades: Grade[], from: CardState = fresh) {
  let state = from;
  const intervals: number[] = [];
  for (const grade of grades) {
    const next = schedule(state, grade, now);
    intervals.push(next.intervalDays);
    state = next;
  }
  return { state, intervals };
}

describe('schedule (T-40)', () => {
  it('good: 1 → 3 → 8 → 20 days', () => {
    expect(run(['good', 'good', 'good', 'good']).intervals).toEqual([1, 3, 8, 20]);
  });

  it('easy grows faster and raises ease', () => {
    const { state, intervals } = run(['easy', 'easy', 'easy']);
    expect(intervals[0]).toBe(3);
    expect(intervals[1]).toBe(6);
    expect(intervals[2]).toBeGreaterThan(20);
    expect(state.ease).toBeCloseTo(2.95);
  });

  it('hard grows slowly and lowers ease', () => {
    const { state, intervals } = run(['good', 'good', 'hard']);
    expect(intervals).toEqual([1, 3, 4]);
    expect(state.ease).toBeCloseTo(2.35);
  });

  it('again is a lapse: relearn in 10 minutes, reps reset, ease down', () => {
    const before = run(['good', 'good', 'good']).state;
    const after = schedule(before, 'again', now);
    expect(after).toMatchObject({ reps: 0, lapses: 1, intervalDays: 0, ease: 2.3 });
    expect(after.dueAt.getTime() - now.getTime()).toBe(10 * 60 * 1000);
    // After a lapse, the card restarts at 1 day.
    expect(schedule(after, 'good', now).intervalDays).toBe(1);
  });

  it('ease never drops below 1.3', () => {
    const { state } = run(['again', 'again', 'again', 'again', 'again', 'again', 'again', 'again']);
    expect(state.ease).toBe(1.3);
    expect(state.lapses).toBe(8);
  });

  it('dueAt matches the interval', () => {
    const next = schedule({ ...fresh, reps: 2, intervalDays: 10 }, 'good', now);
    expect(days(next.dueAt)).toBe(next.intervalDays);
  });
});
