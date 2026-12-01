/** Words of a text: letters with inner apostrophes or hyphens ("can't", "laid-back"). */
const WORD = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;

/** Abbreviations whose dot does not end a sentence. */
const ABBREVIATIONS = new Set(['mr', 'mrs', 'ms', 'dr', 'st', 'jr', 'sr', 'vs', 'etc', 'approx']);

/** A speech tag right after a quote: up to four words, then a speech verb. */
const SPEECH_TAG =
  /^(?:[A-Za-z.'’]+ ){0,4}(?:said|says|asked|asks|yelled|shouted|whispered|replied|added|called|muttered|mumbled|laughed|sighed|groaned|answered|admitted|snapped|cried|joked|texted|wrote|told)\b/;

const TERMINATORS = '.!?…';
const CLOSERS = `"'”’)]`;

function isAbbreviation(before: string): boolean {
  const last = /([A-Za-z.]+)$/.exec(before)?.[1] ?? '';
  if (ABBREVIATIONS.has(last.toLowerCase())) return true;
  // Initials and dotted abbreviations: "A.M", "U.S", "e.g".
  return /^(?:[A-Za-z]\.)*[A-Za-z]$/.test(last) && (last.length === 1 || last.includes('.'));
}

/**
 * Splits a paragraph into sentences. A sentence ends after . ! ? or … (plus closing quotes or
 * brackets) followed by a space and a word that does not start in lowercase, so
 * `"Wait!" she said.` and "Mr. Daniels" stay in one sentence. Joining the result with single
 * spaces gives back the paragraph (whitespace normalized).
 */
export function splitSentences(paragraph: string): string[] {
  const text = paragraph.replace(/\s+/g, ' ').trim();
  const sentences: string[] = [];
  let start = 0;
  let i = 0;
  while (i < text.length) {
    if (!TERMINATORS.includes(text.charAt(i))) {
      i++;
      continue;
    }
    const runStart = i;
    while (i < text.length && TERMINATORS.includes(text.charAt(i))) i++;
    const marks = text.slice(runStart, i);
    while (i < text.length && CLOSERS.includes(text.charAt(i))) i++;
    if (i >= text.length) break;
    if (text.charAt(i) !== ' ') continue;
    const next = text.charAt(i + 1);
    // A lowercase word after the mark continues the sentence ("Wait!" she said).
    if (next !== next.toUpperCase()) continue;
    if (marks === '.' && isAbbreviation(text.slice(start, runStart))) continue;
    // A quote followed by its speech tag stays together ("Pickleball?" Mr. Daniels said.).
    if (i > runStart + marks.length && SPEECH_TAG.test(text.slice(i + 1, i + 60))) continue;
    sentences.push(text.slice(start, i));
    start = i + 1;
  }
  const rest = text.slice(start).trim();
  if (rest) sentences.push(rest);
  return sentences;
}

/** Normalized form of a word used as a translation key: lowercase, straight apostrophe. */
export function wordKey(word: string): string {
  return word.toLowerCase().replace(/’/g, "'");
}

/** Words of a sentence with their offsets. */
export function wordTokens(text: string): { text: string; start: number }[] {
  return [...text.matchAll(WORD)].map((m) => ({ text: m[0], start: m.index }));
}
