import { describe, expect, it } from 'vitest';
import { readPolish } from './reading.js';

const cases = (pairs: [string, string][]) => {
  for (const [pl, ru] of pairs) expect(readPolish(pl), pl).toBe(ru);
};

describe('readPolish', () => {
  it('reads the letter pairs', () => {
    cases([
      ['szkoła', 'шко́ўа'],
      ['czas', 'час'],
      ['rzeka', 'жэ́ка'],
      ['żona', 'жо́на'],
      ['herbata', 'хэрба́та'],
      ['chleb', 'хлеп'],
      ['córka', 'цу́рка'],
      ['dżem', 'джэм'],
    ]);
  });

  it('reads soft consonants, spelled with a mark or with i', () => {
    cases([
      ['dzień dobry', 'джьень до́бры'],
      ['cześć', 'чэщчь'],
      ['ciocia', 'чёчя'],
      ['siostra', 'щёстра'],
      ['zima', 'жьи́ма'],
      ['źle', 'жьле'],
      ['nic', 'ниц'],
      ['pies', 'пес'],
      ['kiedy', 'ке́ды'],
      ['lato', 'ля́то'],
      ['Maria', 'ма́рья'],
    ]);
  });

  it('reads nasal vowels by the next sound', () => {
    cases([
      ['dziękuję', 'джьенку́е'],
      ['pięć', 'пеньчь'],
      ['ząb', 'зомп'],
      ['mąż', 'моⁿш'],
      ['są', 'соⁿ'],
      ['mięso', 'ме́ⁿсо'],
      ['ręka', 'рэ́нка'],
      ['proszę', 'про́шэ'],
      ['wziął', 'вжьёў'],
    ]);
  });

  it('devoices at the end and before voiceless sounds, voices before voiced ones', () => {
    cases([
      ['przepraszam', 'пшэпра́шам'],
      ['trzy', 'тшы'],
      ['kwiat', 'кфят'],
      ['wtorek', 'фто́рэк'],
      ['też', 'тэш'],
      ['prośba', 'про́жьба'],
      ['wszystko', 'фшы́стко'],
      ['trwała', 'трфа́ўа'],
      ['pierwszy', 'пе́рфшы'],
    ]);
  });

  it('joins prepositions to the next word', () => {
    cases([
      ['w Polsce', 'ф по́льсцэ'],
      ['w domu', 'в до́му'],
      ['z Polski', 'с по́льски'],
      ['z Ukrainy', 'з украи́ны'],
    ]);
  });

  it('reads j, au and eu', () => {
    cases([
      ['ja', 'я'],
      ['moja', 'мо́я'],
      ['zjem', 'зъем'],
      ['mój', 'муй'],
      ['auto', 'а́ўто'],
      ['nauka', 'нау́ка'],
      ['euro', 'э́ўро'],
    ]);
  });

  it('puts the stress of a one-syllable verb on nie', () => {
    cases([
      ['Nie wiem.', 'не́ вем.'],
      ['Nie rozumiem.', 'не розу́мем.'],
    ]);
  });

  it('stresses the third syllable from the end in the past "we / you", the conditional and some words', () => {
    cases([
      ['byliśmy', 'бы́лищмы'],
      ['robiłyście', 'роби́ўыщче'],
      ['chciałabym', 'хчя́ўабым'],
      ['mogłaby', 'мо́гўабы'],
      ['uniwersytet', 'унивэ́рсытэт'],
      ['oczywiście', 'очыви́щче'],
      ['robiłam', 'роби́ўам'],
    ]);
  });

  it('drops ł with no vowel next to it', () => {
    cases([
      ['mógł', 'мук'],
      ['poszedł', 'по́шэт'],
      ['mógłbym', 'му́гбым'],
      ['jabłko', 'я́пко'],
      ['poszedłem', 'пошэ́дўэм'],
      ['był', 'быў'],
    ]);
  });

  it('reads irregular and foreign words from the list of exceptions', () => {
    cases([
      ['pięćset', 'пе́ньцэт'],
      ['sześćset', 'шэ́йсэт'],
      ['dziewięćset', 'джье́веньцэт'],
      ['pięćdziesiąt', 'пеньджье́щёнт'],
      ['w weekend', 'в ўи́кэнт'],
      ['mail', 'мэйль'],
      ['maila', 'мэ́йля'],
      ['maile', 'мэ́йле'],
      ['menu', 'мэни́'],
      ['premia', 'прэ́мья'],
      ['alergię', 'але́ргье'],
      ['IT', 'ай-ти́'],
    ]);
  });

  it('keeps the stress of nouns in -yka in every form', () => {
    cases([
      ['muzyka', 'му́зыка'],
      ['muzyki', 'му́зыки'],
      ['gramatykę', 'грама́тыкэ'],
    ]);
  });

  it('reads 15 and 19 without н', () => {
    cases([
      ['piętnaście', 'петна́щче'],
      ['dziewiętnasty', 'джьеветна́сты'],
      ['piętro', 'пе́нтро'],
    ]);
  });

  it('puts the stress on a preposition before a one-syllable pronoun', () => {
    cases([
      ['ode mnie', 'одэ́ мне'],
      ['ze mną', 'зэ́ мноⁿ'],
      ['do niej', 'до́ ней'],
      ['do domu', 'до до́му'],
    ]);
  });

  it('keeps w and z voiced before an unknown word', () => {
    cases([
      ['Jestem w…', 'е́стэм в…'],
      ['Jestem z…', 'е́стэм з…'],
    ]);
  });

  it('keeps punctuation, drops bold marks, uses exceptions, rejects unknown letters', () => {
    expect(readPolish('**Jestem** głodny!')).toBe('е́стэм гўо́дны!');
    expect(readPolish('pizza')).toBe('пи́ца');
    expect(() => readPolish('кот')).toThrow('Cannot read');
  });
});
