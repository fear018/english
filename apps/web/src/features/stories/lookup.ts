import {
  splitSentences,
  wordKey,
  wordTokens,
  type SentenceTranslation,
  type StoryTranslation,
} from '@engt/shared';

export interface ReaderSentence {
  /** Index across the whole story (stable key for selection). */
  index: number;
  text: string;
  translation: SentenceTranslation | null;
}

/**
 * Sentences per paragraph for rendering. With a translation the stored sentences are used (they
 * match the text); without one the paragraph is split the same way, untranslated.
 */
export function readerParagraphs(
  paragraphs: string[],
  translation: StoryTranslation | null,
): ReaderSentence[][] {
  let index = 0;
  return paragraphs.map((paragraph, p) => {
    const translated = translation?.[p];
    const sentences: (SentenceTranslation | string)[] = translated ?? splitSentences(paragraph);
    return sentences.map((s) => ({
      index: index++,
      text: typeof s === 'string' ? s : s.text,
      translation: typeof s === 'string' ? null : s,
    }));
  });
}

export interface WordLookup {
  word: string;
  /** Russian for the word in this sentence. */
  ru: string | null;
  /** A phrase of this sentence that contains the word ("figure out"), if any. */
  phrase: { text: string; ru: string } | null;
}

/** Translation of a tapped word in its sentence, plus the phrase it belongs to. */
export function lookupWord(sentence: SentenceTranslation, word: string): WordLookup {
  const key = wordKey(word);
  const phrase =
    sentence.phrases
      .filter((p) => wordTokens(p.text).some((t) => wordKey(t.text) === key))
      .sort((a, b) => a.text.length - b.text.length)[0] ?? null;
  return { word, ru: sentence.words[key] ?? null, phrase };
}

/** Sentences from `from` to `to` (story-wide indices, any order), for a text selection. */
export function sentencesBetween(
  paragraphs: ReaderSentence[][],
  from: number,
  to: number,
): ReaderSentence[] {
  const [lo, hi] = from <= to ? [from, to] : [to, from];
  return paragraphs.flat().filter((s) => s.index >= lo && s.index <= hi);
}
