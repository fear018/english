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

/** Function words ignored by content-word comparisons. */
export const STOPWORDS = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'but',
  'so',
  'if',
  'then',
  'than',
  'because',
  'as',
  'of',
  'to',
  'in',
  'on',
  'at',
  'by',
  'for',
  'with',
  'from',
  'about',
  'into',
  'over',
  'after',
  'before',
  'up',
  'down',
  'out',
  'off',
  'i',
  'me',
  'my',
  'mine',
  'you',
  'your',
  'yours',
  'he',
  'him',
  'his',
  'she',
  'her',
  'hers',
  'it',
  'its',
  'we',
  'us',
  'our',
  'they',
  'them',
  'their',
  'this',
  'that',
  'these',
  'those',
  'there',
  'here',
  'be',
  'am',
  'is',
  'are',
  'was',
  'were',
  'been',
  'being',
  'do',
  'does',
  'did',
  'have',
  'has',
  'had',
  'will',
  'would',
  'can',
  'could',
  'shall',
  'should',
  'may',
  'might',
  'must',
  'not',
  'no',
  'yes',
  'very',
  'really',
  'just',
  'too',
  'also',
  'well',
  'oh',
  'okay',
  'ok',
  'yeah',
  'like',
  'some',
  'any',
  'what',
  'which',
  'who',
  'when',
  'where',
  'how',
  'why',
  'all',
  'more',
  'most',
  'other',
  'such',
  'own',
  'same',
  'only',
  'now',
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

const lemmaCache = new Map<string, string>();

/** Dictionary form of a single word: verb form first, then noun, then adjective. */
export function lemmatize(word: string): string {
  const cached = lemmaCache.get(word);
  if (cached) return cached;
  let lemma = word;
  if (/^[a-z]+$/.test(word)) {
    const verb = lemmatizer.verb(word);
    if (verb !== word) lemma = verb;
    else {
      const noun = lemmatizer.noun(word);
      lemma = noun !== word ? noun : lemmatizer.adjective(word);
    }
  }
  lemmaCache.set(word, lemma);
  return lemma;
}

export function lemmas(text: string): string[] {
  return tokenize(text).map(lemmatize);
}

/** Lemmas of content words (stopwords and fillers removed). */
export function contentLemmas(text: string): string[] {
  return tokenize(text)
    .filter((token) => !STOPWORDS.has(token))
    .map(lemmatize)
    .filter((lemma) => !STOPWORDS.has(lemma));
}

function lemmaSet(text: string): Set<string> {
  const content = contentLemmas(text);
  return new Set(content.length > 0 ? content : lemmas(text));
}

/**
 * Symmetric token-set similarity (Dice coefficient over content lemmas), 0..1.
 * Falls back to all lemmas when a text has no content words. Used for R-15.
 */
export function tokenSetSimilarity(a: string, b: string): number {
  const setA = lemmaSet(a);
  const setB = lemmaSet(b);
  if (setA.size === 0 && setB.size === 0) return 1;
  if (setA.size === 0 || setB.size === 0) return 0;
  let shared = 0;
  for (const lemma of setA) if (setB.has(lemma)) shared += 1;
  return (2 * shared) / (setA.size + setB.size);
}

/**
 * Share of the needle's content lemmas present in the haystack, 0..1.
 * Used for suggestion tracking (8.3): a hint repeated inside a longer utterance still counts.
 */
export function tokenSetContainment(needle: string, haystack: string): number {
  const setNeedle = lemmaSet(needle);
  if (setNeedle.size === 0) return 0;
  const setHaystack = new Set(lemmas(haystack));
  let shared = 0;
  for (const lemma of setNeedle) if (setHaystack.has(lemma)) shared += 1;
  return shared / setNeedle.size;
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
