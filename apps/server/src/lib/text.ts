import lemmatizer from 'wink-lemmatizer';

/** Hesitation sounds that STT emits and that never carry meaning. */
export const FILLERS = new Set([
  'um',
  'umm',
  'uh',
  'uhh',
  'er',
  'erm',
  'ah',
  'eh',
  'hmm',
  'mm',
  'mhm',
]);

const PRONOUN_IS = new Set([
  'it',
  'he',
  'she',
  'that',
  'what',
  'there',
  'here',
  'who',
  'where',
  'how',
]);

const IRREGULAR_CONTRACTIONS: Record<string, string> = {
  "won't": 'will not',
  "can't": 'can not',
  "shan't": 'shall not',
  "ain't": 'is not',
  "let's": 'let us',
};

function expandContraction(word: string): string {
  const irregular = IRREGULAR_CONTRACTIONS[word];
  if (irregular) return irregular;
  if (word.endsWith("n't")) return `${word.slice(0, -3)} not`;
  if (word.endsWith("'re")) return `${word.slice(0, -3)} are`;
  if (word.endsWith("'ve")) return `${word.slice(0, -3)} have`;
  if (word.endsWith("'ll")) return `${word.slice(0, -3)} will`;
  if (word.endsWith("'d")) return `${word.slice(0, -2)} would`;
  if (word.endsWith("'m")) return `${word.slice(0, -2)} am`;
  if (word.endsWith("'s")) {
    const base = word.slice(0, -2);
    return PRONOUN_IS.has(base) ? `${base} is` : base;
  }
  return word;
}

/** Lowercases, unifies apostrophes, expands contractions, strips punctuation. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’ʼ`]/g, "'")
    .replace(/[^a-z0-9'\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => expandContraction(word.replace(/^['-]+|['-]+$/g, '')))
    .join(' ')
    .replace(/'/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Normalized words without fillers. Hyphenated words are split. */
export function tokenize(text: string): string[] {
  return normalize(text)
    .split(/[\s-]+/)
    .filter((token) => token.length > 0 && !FILLERS.has(token));
}

/**
 * Finds a (multi-word) phrase in a lemma sequence: all words in order, with at most `maxGap`
 * other words between consecutive phrase words ("figured it out" matches "figure out").
 * Returns the index range in `sequence` or null.
 */
export function findPhrase<T = string>(
  sequence: T[],
  phrase: T[],
  maxGap = 2,
  equals: (a: T, b: T) => boolean = (a, b) => a === b,
): { start: number; end: number } | null {
  if (phrase.length === 0) return null;
  for (let start = 0; start < sequence.length; start++) {
    const head = sequence[start];
    const first = phrase[0];
    if (head === undefined || first === undefined || !equals(head, first)) continue;
    let position = start;
    let matched = 1;
    while (matched < phrase.length) {
      let found = -1;
      for (let i = position + 1; i <= Math.min(sequence.length - 1, position + 1 + maxGap); i++) {
        const candidate = sequence[i];
        const wanted = phrase[matched];
        if (candidate !== undefined && wanted !== undefined && equals(candidate, wanted)) {
          found = i;
          break;
        }
      }
      if (found === -1) break;
      position = found;
      matched += 1;
    }
    if (matched === phrase.length) return { start, end: position };
  }
  return null;
}

/**
 * Every plausible dictionary form of a word: the word itself, its verb, noun and adjective lemmas,
 * and a naive plural / third-person form for words the lemmatizer does not know ("coworkers").
 */
export function lemmaCandidates(word: string): Set<string> {
  const forms = new Set<string>([word]);
  if (/^[a-z]+$/.test(word)) {
    forms.add(lemmatizer.verb(word));
    forms.add(lemmatizer.noun(word));
    forms.add(lemmatizer.adjective(word));
    if (word.endsWith('ies') && word.length > 4) forms.add(`${word.slice(0, -3)}y`);
    else if (word.endsWith('es') && word.length > 3) {
      forms.add(word.slice(0, -2));
      forms.add(word.slice(0, -1));
    } else if (word.endsWith('s') && !word.endsWith('ss') && word.length > 3) {
      forms.add(word.slice(0, -1));
    }
  }
  return forms;
}

/** True when two words can share a dictionary form. */
export function sameLemma(a: Set<string>, b: Set<string>): boolean {
  for (const form of a) if (b.has(form)) return true;
  return false;
}

export function wordCount(text: string): number {
  return tokenize(text).length;
}
