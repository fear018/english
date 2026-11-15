/** IELTS-style bands: 0.5 steps; this app's estimates stay within 3.0–9.0. */
export const MIN_BAND = 3;
export const MAX_BAND = 9;

/** Clamps a model-given band and snaps it to the nearest half band. */
export function snapBand(value: number): number {
  const clamped = Math.min(MAX_BAND, Math.max(MIN_BAND, value));
  return Math.round(clamped * 2) / 2;
}

/**
 * Overall estimate from criterion bands: the average rounded to the nearest half band
 * (x.25 rounds up to x.5, x.75 up to the next whole band, as IELTS does).
 */
export function overallBand(bands: number[]): number | null {
  if (bands.length === 0) return null;
  const average = bands.reduce((sum, band) => sum + band, 0) / bands.length;
  return Math.floor(average * 2 + 0.5) / 2;
}

/** Phases that belong to the Part 2 talk. */
export const MONOLOGUE_PHASES = new Set(['cue_card', 'monologue']);
