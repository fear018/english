import { describe, expect, it } from 'vitest';
import { isoWeekday, localDateKey, plannedActivity, startOfIsoWeek, streak } from './plan.js';

const settings = { practiceDays: [1, 2, 3, 4], vlogDay: 5 };

describe('plannedActivity (weekly loop)', () => {
  it('practice Mon–Thu, vlog Fri, rest on the weekend', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((d) => plannedActivity(d, settings))).toEqual([
      'practice',
      'practice',
      'practice',
      'practice',
      'vlog',
      'rest',
      'rest',
    ]);
  });

  it('the vlog day wins if it is also a practice day', () => {
    expect(plannedActivity(1, { practiceDays: [1], vlogDay: 1 })).toBe('vlog');
  });
});

describe('streak', () => {
  const now = new Date(2026, 10, 15, 12); // Sunday
  const key = (offset: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() - offset);
    return localDateKey(d);
  };

  it('counts consecutive days including today', () => {
    expect(streak([key(0), key(1), key(2), key(4)], now)).toBe(3);
  });

  it('starts from yesterday when today has no activity yet', () => {
    expect(streak([key(1), key(2)], now)).toBe(2);
  });

  it('is 0 after a missed day', () => {
    expect(streak([key(2), key(3)], now)).toBe(0);
  });
});

describe('dates', () => {
  it('computes ISO weekday and week start', () => {
    const sunday = new Date(2026, 10, 15, 18);
    expect(isoWeekday(sunday)).toBe(7);
    expect(localDateKey(startOfIsoWeek(sunday))).toBe('2026-11-09');
  });
});
