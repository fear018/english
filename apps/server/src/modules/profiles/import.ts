import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { grammarProfileItems } from '../../db/schema/index.js';
import { parseCsvObjects } from '../../lib/csv.js';
import {
  cefrIndex,
  importWordlist,
  type CefrLevel,
  type WordlistRow,
} from '../wordlist/wordlist.js';
import { firstLevel, parseGrammarProfile } from './grammar.js';

export const DEFAULT_PROFILES_DIR = fileURLToPath(
  new URL('../../../../../data/profiles', import.meta.url),
);

export const PROFILE_FILES = {
  vocabulary: 'cefrj-vocabulary-profile-1.5.csv',
  vocabularyC: 'octanove-vocabulary-profile-c1c2-1.0.csv',
  grammar: 'cefrj-grammar-profile-20180315.csv',
} as const;

/**
 * Vocabulary rows from the CEFR-J (A1–B2) and Octanove (C1–C2) profiles.
 * Headwords like "a.m./A.M./am" are split; multi-word headwords are skipped (matching is per word);
 * the lowest level wins for duplicates.
 */
export function parseVocabularyProfiles(...files: string[]): WordlistRow[] {
  const best = new Map<string, WordlistRow>();
  for (const text of files) {
    for (const row of parseCsvObjects(text)) {
      const level = firstLevel(row.CEFR);
      if (!level) continue;
      const pos = (row.pos ?? '').trim().toLowerCase();
      for (const raw of (row.headword ?? '').split('/')) {
        const word = raw.trim().toLowerCase();
        if (!word || /\s/.test(word) || !/^[a-z][a-z'-]*$/.test(word)) continue;
        const key = `${word}|${pos}`;
        const current = best.get(key);
        if (!current || cefrIndex(level) < cefrIndex(current.level))
          best.set(key, { word, pos, level });
      }
    }
  }
  return [...best.values()];
}

export interface ProfilesImportResult {
  words: number;
  wordsByLevel: Record<CefrLevel, number>;
  grammarItems: number;
}

/** Loads the vocabulary and grammar profiles into the database (idempotent). */
export async function importProfiles(
  db: Db,
  dir: string = DEFAULT_PROFILES_DIR,
): Promise<ProfilesImportResult> {
  const read = (file: string) => readFile(join(dir, file), 'utf8');
  const words = parseVocabularyProfiles(
    await read(PROFILE_FILES.vocabulary),
    await read(PROFILE_FILES.vocabularyC),
  );
  await importWordlist(db, words);
  const wordsByLevel = { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0, C2: 0 };
  for (const w of words) wordsByLevel[w.level] += 1;

  const items = parseGrammarProfile(parseCsvObjects(await read(PROFILE_FILES.grammar)));
  if (items.length > 0) {
    await db
      .insert(grammarProfileItems)
      .values(items)
      .onConflictDoUpdate({
        target: grammarProfileItems.code,
        set: {
          name: sql`excluded.name`,
          category: sql`excluded.category`,
          level: sql`excluded.level`,
          levelSource: sql`excluded.level_source`,
          register: sql`excluded.register`,
          spokenAlternative: sql`excluded.spoken_alternative`,
          sort: sql`excluded.sort`,
        },
      });
  }
  return { words: words.length, wordsByLevel, grammarItems: items.length };
}
