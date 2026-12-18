import { wordKey, wordTokens } from '@engt/shared';
import { lemmaCandidates } from '../../lib/text.js';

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

/** Oxford words of a story (any inflection, as in the coverage check), each listed once. */
export function storyOxfordWords(paragraphs: string[], index: Map<string, string[]>): string[] {
  const found = new Set<string>();
  for (const paragraph of paragraphs) {
    for (const token of wordTokens(paragraph)) {
      for (const form of lemmaCandidates(wordKey(token.text))) {
        for (const word of index.get(form) ?? []) found.add(word);
      }
    }
  }
  return [...found];
}
