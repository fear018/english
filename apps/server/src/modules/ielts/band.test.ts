import { describe, expect, it } from 'vitest';
import { overallBand, snapBand } from './band.js';

describe('snapBand', () => {
  it('snaps to half bands within 3–9', () => {
    expect(snapBand(5.3)).toBe(5.5);
    expect(snapBand(5.2)).toBe(5);
    expect(snapBand(1)).toBe(3);
    expect(snapBand(9.5)).toBe(9);
  });
});

describe('overallBand', () => {
  it('rounds the average like IELTS', () => {
    expect(overallBand([5, 5.5, 5])).toBe(5); // 5.17
    expect(overallBand([5, 5.5, 5.5])).toBe(5.5); // 5.33
    expect(overallBand([6, 6.5, 6, 6.5])).toBe(6.5); // 6.25 → 6.5
    expect(overallBand([6.5, 7, 7, 7.5])).toBe(7); // 7.0
    expect(overallBand([6.5, 7, 7, 7])).toBe(7); // 6.875 → 7
    expect(overallBand([])).toBeNull();
  });
});
