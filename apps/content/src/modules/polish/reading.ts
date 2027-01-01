/*
 * How to read Polish in Russian letters ("dziękuję" → "дженку́е"), for learners who do not know
 * the spelling yet. Polish spelling is regular, so this is rules plus a short list of exceptions:
 * letters → sounds → voicing → Russian letters with the stress on the last syllable but one.
 * Marks in the hint: "ь" keeps ź and dź soft before a vowel (жьи, джье: plain "жи", "дже" are hard
 * in Russian), "ⁿ" is a nasal vowel without a full "н" (są → соⁿ).
 */

type Vowel = 'a' | 'e' | 'i' | 'o' | 'u' | 'y';
type Sound =
  | { vowel: Vowel }
  /** `soft`: a consonant softened by "i" before a vowel (pies, kiedy). */
  | { consonant: string; soft?: boolean }
  /** The vowel before it is said through the nose. */
  | { nasal: true };

/** Words that are not read by the rules. */
const EXCEPTIONS: Record<string, string> = {
  pięćset: 'пе́ньцэт',
  sześćset: 'шэ́йсэт',
  dziewięćset: 'джье́веньцэт',
  pięćdziesiąt: 'пеньджье́щёнт',
  sześćdziesiąt: 'шэжьджье́щёнт',
  dziewięćdziesiąt: 'джьевеньджье́щёнт',
  weekend: 'ўи́кэнт',
  weekendu: 'ўикэ́нду',
  sms: 'эсэмэ́с',
  l: 'эль',
  pizza: 'пи́ца',
  pizzę: 'пи́цэ',
  mail: 'мэйль',
  maila: 'мэ́йля',
  maile: 'мэ́йле',
  menu: 'мэни́',
  premia: 'прэ́мья',
  kopia: 'ко́пья',
  alergia: 'але́ргья',
  alergię: 'але́ргье',
  it: 'ай-ти́',
  wifi: 'ви́фи',
  hiszpania: 'хишпа́нья',
  hiszpanii: 'хишпа́ньи',
};

/**
 * Words with the stress on the third syllable from the end: "we / you" of the past tense (byliśmy),
 * the conditional (mogłabym) and some foreign words and numbers.
 */
const EARLY_STRESS_ENDING = /(?:li|ły)(?:śmy|ście)$|(?:ł|ła|ło|li|ły)by(?:m|ś)?$/;
/** Nouns in -yka keep that stress in every form of the same length: muzyki, gramatykę. */
const EARLY_STRESS_NOUN = /^(?:muzy|gramaty)(?:k[aiąęo]|ce)$/;
const EARLY_STRESS = new Set(['czterysta', 'siedemset', 'osiemset', 'uniwersytet']);

const VOWELS: Record<string, Vowel> = {
  a: 'a',
  e: 'e',
  i: 'i',
  o: 'o',
  u: 'u',
  ó: 'u',
  y: 'y',
};
const NASALS: Record<string, Vowel> = { ą: 'o', ę: 'e' };
const DIGRAPHS = ['ch', 'cz', 'sz', 'rz', 'dz', 'dż', 'dź'];
const SOFTENED: Record<string, string> = { s: 'ś', z: 'ź', c: 'ć', dz: 'dź', n: 'ń' };

/** Before these ą and ę stay nasal vowels; before the others a full m, n or ń is heard. */
const FRICATIVES = new Set(['s', 'z', 'sz', 'ż', 'rz', 'ś', 'ź', 'ch', 'f', 'w']);

/** Voiced consonant → its voiceless pair. */
const VOICELESS: Record<string, string> = {
  b: 'p',
  d: 't',
  g: 'k',
  w: 'f',
  z: 's',
  ż: 'sz',
  rz: 'sz',
  dz: 'c',
  dż: 'cz',
  ź: 'ś',
  dź: 'ć',
};
const VOICED = Object.fromEntries(
  Object.entries(VOICELESS)
    .filter(([voiced]) => voiced !== 'rz')
    .map(([voiced, voiceless]) => [voiceless, voiced]),
);
const isVoiced = (c: string) => c in VOICELESS;
const isVoiceless = (c: string) => c in VOICED || c === 'ch';

const RUSSIAN: Record<string, string> = {
  p: 'п',
  b: 'б',
  t: 'т',
  d: 'д',
  k: 'к',
  g: 'г',
  f: 'ф',
  w: 'в',
  s: 'с',
  z: 'з',
  sz: 'ш',
  ż: 'ж',
  rz: 'ж',
  ch: 'х',
  c: 'ц',
  dz: 'дз',
  cz: 'ч',
  dż: 'дж',
  ś: 'щ',
  ź: 'жь',
  ć: 'чь',
  dź: 'джь',
  ń: 'нь',
  n: 'н',
  m: 'м',
  l: 'ль',
  ł: 'ў',
  r: 'р',
  j: 'й',
};
const ALWAYS_SOFT = new Set(['ś', 'ź', 'ć', 'dź', 'ń', 'l', 'j']);
/** Russian ж is hard whatever follows, so the soft sign stays before a vowel. */
const KEEPS_SOFT_SIGN = new Set(['ź', 'dź']);
/** After these a softening "i" is heard as a separate й (Maria, radio, Anglia). */
const SPLIT_SOFT = new Set(['r', 't', 'd', 'l']);
const HARD_VOWEL: Record<Vowel, string> = { a: 'а', e: 'э', i: 'и', o: 'о', u: 'у', y: 'ы' };
const SOFT_VOWEL: Record<Vowel, string> = { a: 'я', e: 'е', i: 'и', o: 'ё', u: 'ю', y: 'ы' };

/** Prepositions are said together with the next word, so they take its voicing. */
const PREPOSITIONS = new Set(['w', 'z', 'od', 'bez', 'pod', 'nad', 'przed', 'przez']);

/** A preposition and a pronoun of one syllable share one stress, on the preposition: ode mnie. */
const STRESSED_PREPOSITION =
  /^(?:ode|beze|nade|pode|przede|przeze|do|dla|na|za|ze|we|po|o|u|od|bez|nad|pod|przed|przez|poza)$/;
const SHORT_PRONOUN = /^(?:mnie|mną|nas|was|nim|nią|niej|nich)$/;

/** No н in the standard "piętnaście", "dziewiętnasty". */
const spelledAsHeard = (word: string) => word.replace(/^(p|dziew)iętna(?=st|śc)/, '$1ietna');

const isVowelLetter = (c: string | undefined) => c !== undefined && (c in VOWELS || c in NASALS);

function toSounds(word: string): Sound[] {
  const sounds: (Exclude<Sound, { nasal: true }> | { nasal: Vowel })[] = [];
  let at = 0;
  while (at < word.length) {
    const letter = word.charAt(at);
    const nasal = NASALS[letter];
    const vowel = VOWELS[letter];
    if (nasal) {
      sounds.push({ nasal });
      at += 1;
    } else if (letter === 'u' && /(^|[^nz])[ae]$/.test(word.slice(0, at))) {
      // auto, Europa: one syllable; nauka and zaufać are two.
      sounds.push({ consonant: 'ł' });
      at += 1;
    } else if (vowel) {
      sounds.push({ vowel });
      at += 1;
    } else {
      const pair = word.slice(at, at + 2);
      const spelled = DIGRAPHS.includes(pair) ? pair : letter;
      at += spelled.length;
      const base = spelled === 'h' ? 'ch' : spelled;
      if (!(base in RUSSIAN)) throw new Error(`Cannot read "${spelled}" in "${word}"`);
      if (word[at] !== 'i') {
        sounds.push({ consonant: base });
        continue;
      }
      const silent = isVowelLetter(word[at + 1]);
      if (silent) at += 1;
      const softened = SOFTENED[base];
      if (softened) sounds.push({ consonant: softened });
      else sounds.push(silent ? { consonant: base, soft: true } : { consonant: base });
    }
  }
  return sounds.flatMap((sound, i): Sound[] => {
    if (!('nasal' in sound)) return [sound];
    const next = sounds[i + 1];
    const vowel = { vowel: sound.nasal };
    if (!next) return sound.nasal === 'e' ? [vowel] : [vowel, { nasal: true }];
    const consonant = 'consonant' in next ? next.consonant : '';
    if (consonant === 'l' || consonant === 'ł') return [vowel];
    if (consonant === 'p' || consonant === 'b') return [vowel, { consonant: 'm' }];
    if (FRICATIVES.has(consonant)) return [vowel, { nasal: true }];
    return [vowel, { consonant: consonant === 'ć' || consonant === 'dź' ? 'ń' : 'n' }];
  });
}

/** "ł" with no vowel next to it is not heard: mógł, poszedł, jabłko. */
const dropSilentL = (sounds: Sound[]) =>
  sounds.filter((sound, i) => {
    const before = sounds[i - 1];
    const next = sounds[i + 1];
    const silent =
      'consonant' in sound &&
      sound.consonant === 'ł' &&
      before &&
      'consonant' in before &&
      !(next && 'vowel' in next);
    return !silent;
  });

/** Voicing inside a word; `after` is the first sound of a word said together with this one. */
function applyVoicing(sounds: Sound[], after: Sound | undefined): Sound[] {
  const result = sounds.map((s) => ({ ...s }));
  result.forEach((sound, i) => {
    const previous = result[i - 1];
    // "r" between them does not stop it: trwać, krwi.
    const overR = previous && 'consonant' in previous && previous.consonant === 'r';
    const before = overR ? result[i - 2] : previous;
    if (
      'consonant' in sound &&
      (sound.consonant === 'w' || sound.consonant === 'rz') &&
      before &&
      'consonant' in before &&
      isVoiceless(before.consonant)
    ) {
      sound.consonant = VOICELESS[sound.consonant] ?? sound.consonant;
    }
  });
  for (let i = result.length - 1; i >= 0; i -= 1) {
    const sound = result[i];
    if (!sound || !('consonant' in sound)) continue;
    const last = i === result.length - 1;
    const next = last ? after : result[i + 1];
    const nextConsonant = next && 'consonant' in next ? next.consonant : '';
    if ((last && !after) || isVoiceless(nextConsonant)) {
      sound.consonant = VOICELESS[sound.consonant] ?? sound.consonant;
    } else if (isVoiced(nextConsonant)) {
      sound.consonant = VOICED[sound.consonant] ?? sound.consonant;
    }
  }
  return result;
}

const isSoft = (sound: Sound | undefined) =>
  sound !== undefined &&
  'consonant' in sound &&
  (sound.soft === true || ALWAYS_SOFT.has(sound.consonant));

const countVowels = (sounds: Sound[]) => sounds.filter((s) => 'vowel' in s).length;

/** Which vowel is stressed (from 0), -1 for a word of one syllable. */
function stressedVowel(word: string, vowels: number): number {
  if (vowels < 2) return -1;
  const early =
    vowels > 2 &&
    (EARLY_STRESS_ENDING.test(word) || EARLY_STRESS_NOUN.test(word) || EARLY_STRESS.has(word));
  return vowels - (early ? 3 : 2);
}

function toRussian(sounds: Sound[], stressed: number): string {
  const isYo = (i: number) => {
    const sound = sounds[i];
    const before = sounds[i - 1];
    return sound !== undefined && 'vowel' in sound && sound.vowel === 'o' && isSoft(before);
  };
  const manyYo = sounds.filter((_, i) => isYo(i)).length > 1;
  let seen = 0;
  let out = '';
  sounds.forEach((sound, i) => {
    const before = sounds[i - 1];
    if ('nasal' in sound) {
      out += 'ⁿ';
      return;
    }
    if ('consonant' in sound) {
      const next = sounds[i + 1];
      const letters = RUSSIAN[sound.consonant] ?? '';
      if (!next || !('vowel' in next)) out += letters;
      else if (sound.consonant === 'j') out += before && 'consonant' in before ? 'ъ' : '';
      else {
        out += KEEPS_SOFT_SIGN.has(sound.consonant) ? letters : letters.replace(/ь$/, '');
        if (sound.soft && SPLIT_SOFT.has(sound.consonant)) out += 'ь';
      }
      return;
    }
    const soft = isSoft(before);
    const afterSch = before && 'consonant' in before && before.consonant === 'ś';
    const letter =
      afterSch && (sound.vowel === 'a' || sound.vowel === 'u')
        ? HARD_VOWEL[sound.vowel]
        : (soft ? SOFT_VOWEL : HARD_VOWEL)[sound.vowel];
    out += letter;
    if (seen === stressed && (letter !== 'ё' || manyYo)) out += '\u0301';
    seen += 1;
  });
  return out;
}

/** Polish text → how to say it in Russian letters. Punctuation stays, `**bold**` marks go. */
export function readPolish(text: string): string {
  const parts = text
    .normalize('NFC')
    .replaceAll('**', '')
    .toLowerCase()
    .split(/([\p{L}]+)/u);
  const wordAfter = (i: number) => (/^\s+$/.test(parts[i + 1] ?? '') ? parts[i + 2] : undefined);
  return parts
    .map((part, i) => {
      if (i % 2 === 0) return part;
      const exception = EXCEPTIONS[part];
      if (exception) return exception;
      const next = wordAfter(i);
      const nextSounds = next ? toSounds(next) : [];
      const sounds = applyVoicing(
        dropSilentL(toSounds(spelledAsHeard(part))),
        // Before an unknown word ("Jestem w…") a preposition keeps its own sound.
        PREPOSITIONS.has(part) ? (nextSounds[0] ?? { vowel: 'a' }) : undefined,
      );
      // "nie" takes the stress of a one-syllable verb: NIE wiem, NIE mam.
      const onNie = part === 'nie' && countVowels(nextSounds) === 1;
      if (next && STRESSED_PREPOSITION.test(part) && SHORT_PRONOUN.test(next)) {
        return toRussian(sounds, countVowels(sounds) - 1);
      }
      return toRussian(sounds, onNie ? 0 : stressedVowel(part, countVowels(sounds)));
    })
    .join('');
}
