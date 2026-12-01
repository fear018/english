import {
  splitSentences,
  wordKey,
  wordTokens,
  type SentenceTranslation,
  type StoryTranslation,
} from '@engt/shared';
import type { StoryTranslateInput, StoryTranslateOutput } from '../../prompts/story-translate.js';

/** Words the reader does not translate. */
const SKIPPED_WORDS = new Set(['a', 'an', 'the']);

/** Sentences per paragraph, as the reader splits them. */
export function storySentences(paragraphs: string[]): string[][] {
  return paragraphs.map(splitSentences);
}

/** Distinct translatable word keys of a sentence, in order of appearance. */
export function sentenceWordKeys(sentence: string): string[] {
  const keys = wordTokens(sentence)
    .map((t) => wordKey(t.text))
    .filter((k) => !SKIPPED_WORDS.has(k));
  return [...new Set(keys)];
}

/** Numbered sentences of the whole story for the translation prompt. */
export function translationRequest(title: string, paragraphs: string[]): StoryTranslateInput {
  let i = 0;
  return {
    title,
    sentences: storySentences(paragraphs)
      .flat()
      .map((text) => ({ i: ++i, text, words: sentenceWordKeys(text) })),
  };
}

export class TranslationIncomplete extends Error {
  constructor(readonly missing: number[]) {
    super(`Translation is missing sentences ${missing.join(', ')}`);
  }
}

/**
 * Turns the model output into the stored translation. Every sentence must be translated; word
 * entries are kept only for words of that sentence, phrases only when they occur in it.
 */
export function assembleTranslation(
  paragraphs: string[],
  output: StoryTranslateOutput,
): StoryTranslation {
  const byIndex = new Map(output.sentences.map((s) => [s.i, s]));
  const missing: number[] = [];
  let i = 0;
  const result = storySentences(paragraphs).map((sentences) =>
    sentences.map((text): SentenceTranslation => {
      i += 1;
      const entry = byIndex.get(i);
      if (!entry || !entry.ru.trim()) {
        missing.push(i);
        return { text, ru: '-', words: {}, phrases: [] };
      }
      const allowed = new Set(sentenceWordKeys(text));
      const words: Record<string, string> = {};
      for (const { w, ru } of entry.words) {
        const key = wordKey(w.trim());
        if (allowed.has(key) && ru.trim()) words[key] = ru.trim();
      }
      const lower = text.toLowerCase();
      const phrases = entry.phrases
        .map((p) => ({ text: p.text.trim(), ru: p.ru.trim() }))
        .filter((p) => p.text.includes(' ') && p.ru && lower.includes(p.text.toLowerCase()))
        .slice(0, 12);
      return { text, ru: entry.ru.trim(), words, phrases };
    }),
  );
  if (missing.length > 0) throw new TranslationIncomplete(missing);
  return result;
}

/** True when the translation was made for exactly these paragraphs. */
export function isTranslationCurrent(paragraphs: string[], translation: StoryTranslation): boolean {
  const sentences = storySentences(paragraphs);
  return (
    sentences.length === translation.length &&
    sentences.every(
      (list, p) =>
        list.length === translation[p]?.length &&
        list.every((text, s) => translation[p]?.[s]?.text === text),
    )
  );
}
