import { findPhrase, lemmaCandidates, lemmatize, sameLemma, tokenize } from '../../lib/text.js';

export interface VocabTargetRef {
  id: string;
  lemma: string;
}

export interface VocabHit {
  targetId: string;
  excerpt: string;
}

/** Lemma sequence for a (multi-word) vocab target. "be in charge of" → [be, in, charge, of]. */
export function targetLemmas(lemma: string): string[] {
  return tokenize(lemma).map(lemmatize);
}

/**
 * Vocab targets used in an utterance (T-34): lemma match, inflected forms count,
 * multi-word items must appear in order (small gaps allowed).
 */
export function detectVocab(utterance: string, targets: VocabTargetRef[]): VocabHit[] {
  // Same tokens as the lemma sequence (fillers removed), so indexes line up.
  const words = tokenize(utterance);
  const sequence = words.map(lemmaCandidates);
  const hits: VocabHit[] = [];
  for (const target of targets) {
    const phrase = tokenize(target.lemma).map(lemmaCandidates);
    const match = findPhrase(sequence, phrase, phrase.length > 1 ? 2 : 0, sameLemma);
    if (!match) continue;
    const from = Math.max(0, match.start - 3);
    const to = Math.min(words.length, match.end + 5);
    hits.push({ targetId: target.id, excerpt: words.slice(from, to).join(' ') });
  }
  return hits;
}
