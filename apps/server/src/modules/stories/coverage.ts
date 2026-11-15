import type { StoryLevel } from '@engt/shared';
import { findPhrase, lemmaCandidates, sameLemma, tokenize } from '../../lib/text.js';
import type { CefrLevel } from '../wordlist/wordlist.js';

/** How many stories each Oxford word should appear in (repetition helps it stick). */
export const TARGET_APPEARANCES = 3;

/** Word levels a story of each level practises: mostly its own level, some from the one below. */
export const STORY_BANDS: Record<StoryLevel, { main: CefrLevel; lower: CefrLevel }> = {
  A2: { main: 'A2', lower: 'A1' },
  B1: { main: 'B1', lower: 'A2' },
  B2: { main: 'B2', lower: 'B1' },
  C1: { main: 'C1', lower: 'B2' },
};

export interface OxfordWord {
  word: string;
  level: CefrLevel;
}

/** Words of a story text as lemma candidates (for phrase and word matching). */
export function textSequence(text: string): Set<string>[] {
  return tokenize(text).map(lemmaCandidates);
}

/** True when a word or phrase (any inflection) occurs in the text. */
export function containsPhrase(sequence: Set<string>[], phrase: string): boolean {
  const wanted = tokenize(phrase).map(lemmaCandidates);
  return wanted.length > 0 && findPhrase(sequence, wanted, 2, sameLemma) !== null;
}

/** Oxford words that occur in the text. */
export function coveredWords(text: string, words: OxfordWord[]): string[] {
  const sequence = textSequence(text);
  const present = new Set<string>();
  for (const candidates of sequence) for (const c of candidates) present.add(c);
  return words
    .filter((w) => [...lemmaCandidates(w.word)].some((c) => present.has(c)))
    .map((w) => w.word);
}

/**
 * Candidate words for the next story: words of the story's band seen in fewer than
 * TARGET_APPEARANCES stories, least seen first (random order among equals), about three quarters
 * from the main level.
 */
export function pickCandidates(
  words: OxfordWord[],
  appearances: Map<string, number>,
  level: StoryLevel,
  count: number,
  random: () => number = Math.random,
): string[] {
  const band = STORY_BANDS[level];
  const rank = (level: CefrLevel) =>
    words
      .filter((w) => w.level === level && (appearances.get(w.word) ?? 0) < TARGET_APPEARANCES)
      .map((w) => ({ word: w.word, seen: appearances.get(w.word) ?? 0, r: random() }))
      .sort((a, b) => a.seen - b.seen || a.r - b.r)
      .map((w) => w.word);
  const mainCount = Math.round(count * 0.75);
  const main = rank(band.main).slice(0, mainCount);
  const lower = rank(band.lower).slice(0, count - main.length);
  return [...main, ...lower];
}

/** Keeps glossary entries whose text (or lemma) really occurs in the final text. */
export function presentGlossary<T extends { text: string; lemma: string }>(
  glossary: T[],
  text: string,
): T[] {
  const sequence = textSequence(text);
  const seen = new Set<string>();
  return glossary.filter((entry) => {
    const key = entry.lemma.toLowerCase();
    if (seen.has(key)) return false;
    const ok = containsPhrase(sequence, entry.text) || containsPhrase(sequence, entry.lemma);
    if (ok) seen.add(key);
    return ok;
  });
}

export function storyWordCount(paragraphs: string[]): number {
  return paragraphs.reduce((sum, p) => sum + tokenize(p).length, 0);
}

/** kebab-case id from a title. */
export function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/g, '');
}
