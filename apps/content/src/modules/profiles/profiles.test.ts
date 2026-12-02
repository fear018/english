import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCsv, parseCsvObjects } from '../../lib/csv.js';
import * as grammarModule from './grammar.js';
import { firstLevel, parseGrammarProfile } from './grammar.js';
import {
  DEFAULT_PROFILES_DIR,
  parseOxfordList,
  parseVocabularyProfiles,
  PROFILE_FILES,
} from './profiles.js';

const read = (file: string) => readFileSync(join(DEFAULT_PROFILES_DIR, file), 'utf8');

describe('parseCsv', () => {
  it('handles quotes, escaped quotes and commas in quotes', () => {
    expect(parseCsv('a,"b, c","say ""hi"""\n1,2,3\n')).toEqual([
      ['a', 'b, c', 'say "hi"'],
      ['1', '2', '3'],
    ]);
    expect(parseCsvObjects('x,y\n1,2')).toEqual([{ x: '1', y: '2' }]);
  });
});

describe('firstLevel', () => {
  it('takes the first CEFR level in a cell', () => {
    expect(firstLevel('A2-C1')).toBe('A2');
    expect(firstLevel('B1, C2')).toBe('B1');
    expect(firstLevel('B2.1')).toBe('B2');
    expect(firstLevel('N/A')).toBeNull();
    expect(firstLevel('')).toBeNull();
  });
});

describe('vocabulary profiles (A1–C2)', () => {
  const rows = parseVocabularyProfiles(
    read(PROFILE_FILES.vocabulary),
    read(PROFILE_FILES.vocabularyC),
  );

  it('covers every level from A1 to C2', () => {
    const levels = new Set(rows.map((r) => r.level));
    expect([...levels].sort()).toEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
    expect(rows.length).toBeGreaterThan(9000);
  });

  it('splits slash headwords and keeps single words only', () => {
    expect(rows.some((r) => r.word === 'am')).toBe(true);
    expect(rows.every((r) => !/\s|\//.test(r.word))).toBe(true);
    expect(rows.find((r) => r.word === 'abandon')?.level).toBe('B1');
  });
});

describe('Oxford 3000 / 5000', () => {
  const rows = parseOxfordList(read(PROFILE_FILES.oxford));
  const words = new Set(rows.map((r) => r.word));

  it('has about 5000 single words from A1 to C1', () => {
    expect(words.size).toBeGreaterThan(4800);
    expect(new Set(rows.map((r) => r.level))).toEqual(new Set(['A1', 'A2', 'B1', 'B2', 'C1']));
    expect(rows.every((r) => /^[a-z][a-z'-]*$/.test(r.word))).toBe(true);
  });

  it('keeps Oxford levels, normalizes apostrophes and skips multi-word headwords', () => {
    const level = (word: string, pos: string) =>
      rows.find((r) => r.word === word && r.pos === pos)?.level;
    expect(level('afford', 'v.')).toBe('B1');
    expect(level('wildlife', 'n.')).toBe('B2');
    expect(level('well-being', 'n.')).toBe('C1');
    expect(words.has("o'clock")).toBe(true);
    expect(words.has('ice cream')).toBe(false);
  });
});

describe('grammar profile (A1–C2)', () => {
  const items = parseGrammarProfile(parseCsvObjects(read(PROFILE_FILES.grammar)));

  it('keeps main items only, each with a level and a category', () => {
    expect(items.length).toBe(262);
    expect(new Set(items.map((i) => i.level))).toEqual(
      new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']),
    );
    expect(items.every((i) => i.category !== 'Other')).toBe(true);
    expect(new Set(items.map((i) => i.code)).size).toBe(items.length);
  });

  it('marks formal, written and British items with a spoken alternative', () => {
    const formal = items.filter((i) => i.register === 'formal');
    expect(formal.length).toBe(41);
    const whom = items.find((i) => i.code === 'PRELO.whom');
    expect(whom?.register).toBe('formal');
    expect(whom?.spokenAlternative).toContain('who');
    expect(items.find((i) => i.code === 'TA.PRPF.AFF')?.register).toBe('spoken');
    expect(items.find((i) => i.code === 'MD.might_as_well.AFF')?.register).toBe('spoken');
    // Every formal code exists in the profile.
    const codes = new Set(items.map((i) => i.code));
    const { FORMAL_ITEMS } = grammarModule;
    expect(Object.keys(FORMAL_ITEMS).filter((c) => !codes.has(c))).toEqual([]);
  });

  it('prefers the Cambridge EGP level and marks editorial levels', () => {
    const sources = items.reduce<Record<string, number>>((acc, i) => {
      acc[i.levelSource] = (acc[i.levelSource] ?? 0) + 1;
      return acc;
    }, {});
    expect(sources.egp).toBeGreaterThan(200);
    expect(sources.editorial).toBe(21);
    expect(items.find((i) => i.name === 'IMPERATIVE (BE)')).toMatchObject({
      level: 'A1',
      levelSource: 'editorial',
    });
  });
});
