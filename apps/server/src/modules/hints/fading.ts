/** Thresholds for R-20 and R-21 (config values). */
export interface FadingRules {
  reducedL3Cap: number;
  reducedLookbackSessions: number;
  reducedMaxL3PerSession: number;
  manualOnlyLookbackSessions: number;
}

export interface FadingInput {
  /** max_l3_hints from settings. */
  settingsMaxL3: number;
  /** Level 3 hints shown per ended practice session of the same unit, newest first. */
  unitHistory: number[];
  /** Level 3 hints shown per ended practice session of any unit, newest first. */
  overallHistory: number[];
}

export interface FadingResult {
  effectiveMaxL3: number;
  /** Level 3 only on manual request (R-21). */
  l3ManualOnly: boolean;
}

/**
 * T-33. R-20: at most 1 L3 hint in each of the last 2 sessions of the unit → cap 2 next session.
 * R-21: 0 L3 hints in the last 3 sessions → level 3 only on manual request.
 */
export function computeFading(input: FadingInput, rules: FadingRules): FadingResult {
  let effectiveMaxL3 = input.settingsMaxL3;

  const unitWindow = input.unitHistory.slice(0, rules.reducedLookbackSessions);
  if (
    unitWindow.length === rules.reducedLookbackSessions &&
    unitWindow.every((count) => count <= rules.reducedMaxL3PerSession)
  ) {
    effectiveMaxL3 = Math.min(effectiveMaxL3, rules.reducedL3Cap);
  }

  const overallWindow = input.overallHistory.slice(0, rules.manualOnlyLookbackSessions);
  const l3ManualOnly =
    overallWindow.length === rules.manualOnlyLookbackSessions &&
    overallWindow.every((count) => count === 0);

  return { effectiveMaxL3, l3ManualOnly };
}
