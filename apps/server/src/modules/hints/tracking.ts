import type { HintLevel, HintStatusValue } from '@engt/shared';
import { contentLemmas, lemmas, tokenSetContainment } from '../../lib/text.js';

export interface TrackingThresholds {
  /** Level 3 "used" threshold (default 0.6). */
  l3Used: number;
  /** Level 3 "partial" threshold (default 0.3). */
  l3Partial: number;
}

/**
 * Resolves a shown hint against the learner's utterance (section 8.3, T-32).
 * L1: keyword lemma appears → used, else ignored.
 * L2: all starter content words in the first half → used; some anywhere → partial; else ignored.
 * L3: token-set similarity (containment) ≥ 0.6 used, ≥ 0.3 partial, else ignored.
 */
export function resolveHint(
  hint: { level: HintLevel; text: string },
  utterance: string,
  thresholds: TrackingThresholds,
): Exclude<HintStatusValue, 'active'> {
  const utteranceLemmas = lemmas(utterance);
  const utteranceSet = new Set(utteranceLemmas);

  if (hint.level === 1) {
    const keywords = contentLemmas(hint.text);
    const candidates = keywords.length > 0 ? keywords : lemmas(hint.text);
    return candidates.some((k) => utteranceSet.has(k)) ? 'used' : 'ignored';
  }

  if (hint.level === 2) {
    const words = [...new Set(contentLemmas(hint.text.replace(/\.\.\.|…/g, ' ')))];
    if (words.length === 0) return 'ignored';
    const firstHalf = new Set(utteranceLemmas.slice(0, Math.ceil(utteranceLemmas.length / 2)));
    if (words.every((w) => firstHalf.has(w))) return 'used';
    if (words.some((w) => utteranceSet.has(w))) return 'partial';
    return 'ignored';
  }

  const score = tokenSetContainment(hint.text, utterance);
  if (score >= thresholds.l3Used) return 'used';
  if (score >= thresholds.l3Partial) return 'partial';
  return 'ignored';
}
