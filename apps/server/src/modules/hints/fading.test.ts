import { describe, expect, it } from 'vitest';
import { computeFading } from './fading.js';

const rules = {
  reducedL3Cap: 2,
  reducedLookbackSessions: 2,
  reducedMaxL3PerSession: 1,
  manualOnlyLookbackSessions: 3,
};

describe('computeFading', () => {
  it('keeps the settings cap without enough history', () => {
    expect(
      computeFading({ settingsMaxL3: 5, unitHistory: [0], overallHistory: [0] }, rules),
    ).toEqual({ effectiveMaxL3: 5, l3ManualOnly: false });
  });

  it('R-20: cap 2 after two unit sessions with at most 1 L3 hint each', () => {
    expect(
      computeFading({ settingsMaxL3: 5, unitHistory: [1, 0, 4], overallHistory: [1, 0, 4] }, rules),
    ).toEqual({ effectiveMaxL3: 2, l3ManualOnly: false });
  });

  it('R-20: no reduction if one of the last two sessions had 2+', () => {
    expect(
      computeFading({ settingsMaxL3: 5, unitHistory: [1, 2], overallHistory: [1, 2] }, rules)
        .effectiveMaxL3,
    ).toBe(5);
  });

  it('never raises a lower settings cap', () => {
    expect(
      computeFading({ settingsMaxL3: 1, unitHistory: [0, 0], overallHistory: [0, 0] }, rules)
        .effectiveMaxL3,
    ).toBe(1);
  });

  it('R-21: manual only after 3 sessions without L3 hints', () => {
    expect(
      computeFading({ settingsMaxL3: 5, unitHistory: [0, 0], overallHistory: [0, 0, 0, 3] }, rules),
    ).toEqual({ effectiveMaxL3: 2, l3ManualOnly: true });
  });

  it('R-21: not manual only if any of the last 3 had an L3 hint', () => {
    expect(
      computeFading({ settingsMaxL3: 5, unitHistory: [], overallHistory: [0, 1, 0] }, rules)
        .l3ManualOnly,
    ).toBe(false);
  });
});
