import type { BandCounts, CardStrength, CefrBand, GrammarStatus } from '@engt/shared';
import type { CefrLevel } from '../wordlist/wordlist.js';

/** Grammar map status: mastered at the R-30 threshold, practising after the first use. */
export function grammarStatus(correct: number, total: number, required: number): GrammarStatus {
  if (correct >= required) return 'mastered';
  if (total > 0) return 'practising';
  return 'not_started';
}

/** SRS strength of a card: new before the first review, known once the interval reaches 21 days. */
export function cardStrength(reps: number, intervalDays: number): CardStrength {
  if (reps === 0) return 'new';
  if (intervalDays >= 21) return 'known';
  return 'learning';
}

export function cefrBand(level: CefrLevel): CefrBand {
  if (level === 'A1' || level === 'A2') return 'A1-A2';
  if (level === 'C1' || level === 'C2') return 'C1-C2';
  return level;
}

export function emptyBands(): BandCounts {
  return { 'A1-A2': 0, B1: 0, B2: 0, 'C1-C2': 0 };
}

/**
 * Distinct content words of a session by CEFR band (vocabulary range).
 * `levelOf` returns the lowest listed level of a word or lemma, or undefined if unlisted.
 */
export function cefrDistribution(
  words: { token: string; lemma: string }[],
  levelOf: (word: string) => CefrLevel | undefined,
): { bands: BandCounts; unlisted: number } {
  const bands = emptyBands();
  let unlisted = 0;
  const seen = new Set<string>();
  for (const { token, lemma } of words) {
    if (seen.has(lemma)) continue;
    seen.add(lemma);
    const level = levelOf(token) ?? levelOf(lemma);
    if (level) bands[cefrBand(level)] += 1;
    else unlisted += 1;
  }
  return { bands, unlisted };
}
