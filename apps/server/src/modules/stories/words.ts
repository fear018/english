import { splitSentences, wordKey, wordTokens, type StoryTranslation } from '@engt/shared';
import { lemmaCandidates } from '../../lib/text.js';

export interface StoryWordOccurrence {
  word: string;
  /** First sentence with the word. */
  sentence: string;
  /** The form used there ("spotted"). */
  token: string;
  /** Russian for the word there (reader translation), if any. */
  ru: string | null;
  count: number;
}

/** Index from every dictionary form to the Oxford headwords it can belong to. */
export function oxfordIndex(words: string[]): Map<string, string[]> {
  const index = new Map<string, string[]>();
  for (const word of words) {
    if (/\s/.test(word)) continue; // multi-word entries are not matched word by word
    for (const form of lemmaCandidates(word)) {
      const list = index.get(form);
      if (list) list.push(word);
      else index.set(form, [word]);
    }
  }
  return index;
}

/**
 * Oxford words of a story (any inflection, as in the coverage check), each with its first
 * sentence, its Russian meaning there and how often it occurs.
 */
export function storyWordOccurrences(
  paragraphs: string[],
  translation: StoryTranslation | null,
  index: Map<string, string[]>,
): StoryWordOccurrence[] {
  const found = new Map<string, StoryWordOccurrence>();
  paragraphs.forEach((paragraph, p) => {
    const sentences: { text: string; words: Record<string, string> }[] =
      translation?.[p] ?? splitSentences(paragraph).map((text) => ({ text, words: {} }));
    for (const sentence of sentences) {
      const words = sentence.words;
      for (const token of wordTokens(sentence.text)) {
        const key = wordKey(token.text);
        const headwords = new Set<string>();
        for (const form of lemmaCandidates(key)) {
          for (const word of index.get(form) ?? []) headwords.add(word);
        }
        for (const word of headwords) {
          const existing = found.get(word);
          if (existing) existing.count += 1;
          else
            found.set(word, {
              word,
              sentence: sentence.text,
              token: token.text,
              ru: words[key] ?? null,
              count: 1,
            });
        }
      }
    }
  });
  return [...found.values()];
}
