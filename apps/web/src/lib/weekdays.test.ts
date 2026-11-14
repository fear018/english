import { describe, expect, it } from 'vitest';
import { isoWeekday, toggleDay } from './weekdays';

describe('weekdays', () => {
  it('maps JS days to ISO weekdays', () => {
    expect(isoWeekday(new Date(2026, 10, 15))).toBe(7); // Sunday
    expect(isoWeekday(new Date(2026, 10, 16))).toBe(1); // Monday
  });

  it('toggles days and keeps them sorted', () => {
    expect(toggleDay([1, 4], 2)).toEqual([1, 2, 4]);
    expect(toggleDay([1, 2, 4], 2)).toEqual([1, 4]);
  });
});
