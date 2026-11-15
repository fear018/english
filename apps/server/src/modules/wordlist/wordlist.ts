import { and, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../../db/client.js';
import { vocabLevels } from '../../db/schema/index.js';
import { lemmatize, tokenize } from '../../lib/text.js';

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

export function cefrIndex(level: CefrLevel): number {
  return CEFR_LEVELS.indexOf(level);
}

const rowSchema = z.object({
  word: z
    .string()
    .trim()
    .min(1)
    .transform((w) => w.toLowerCase()),
  pos: z
    .string()
    .trim()
    .transform((p) => p.toLowerCase()),
  level: z
    .string()
    .trim()
    .transform((l) => l.toUpperCase())
    .pipe(z.enum(CEFR_LEVELS)),
});
export type WordlistRow = z.infer<typeof rowSchema>;

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i++;
      } else quoted = !quoted;
    } else if (char === ',' && !quoted) {
      cells.push(current);
      current = '';
    } else current += char;
  }
  cells.push(current);
  return cells;
}

/** Parses `word,pos,level` CSV (header optional). Returns rows and readable line errors. */
export function parseWordlistCsv(text: string): { rows: WordlistRow[]; errors: string[] } {
  const rows: WordlistRow[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  text.split(/\r?\n/).forEach((line, index) => {
    if (!line.trim() || line.trim().startsWith('#')) return;
    const [word = '', pos = '', level = ''] = splitCsvLine(line);
    if (index === 0 && word.trim().toLowerCase() === 'word') return;
    const parsed = rowSchema.safeParse({ word, pos, level });
    if (!parsed.success) {
      errors.push(`line ${index + 1}: ${parsed.error.issues.map((i) => i.message).join('; ')}`);
      return;
    }
    const key = `${parsed.data.word}|${parsed.data.pos}`;
    if (seen.has(key)) return;
    seen.add(key);
    rows.push(parsed.data);
  });
  return { rows, errors };
}

export type WordlistSource = 'oxford' | 'profile' | 'custom';

export async function importWordlist(
  db: Db,
  rows: WordlistRow[],
  source: WordlistSource = 'custom',
): Promise<number> {
  const chunk = 1000;
  for (let i = 0; i < rows.length; i += chunk) {
    await db
      .insert(vocabLevels)
      .values(rows.slice(i, i + chunk).map((row) => ({ ...row, source })))
      .onConflictDoUpdate({
        target: [vocabLevels.word, vocabLevels.pos],
        set: { level: sql`excluded.level`, source: sql`excluded.source` },
      });
  }
  return rows.length;
}

export interface WordAboveLevel {
  word: string;
  lemma: string;
  level: CefrLevel;
}

/**
 * Words in `text` whose lowest listed CEFR level is above `maxLevel` (T-16).
 * Unlisted words are ignored. Returns [] when no word list is loaded.
 */
export async function findWordsAboveLevel(
  db: Db,
  text: string,
  maxLevel: CefrLevel,
): Promise<WordAboveLevel[]> {
  const tokens = [...new Set(tokenize(text))];
  if (tokens.length === 0) return [];
  const candidates = [...new Set([...tokens, ...tokens.map(lemmatize)])];
  const rows = await db
    .select({ word: vocabLevels.word, level: vocabLevels.level })
    .from(vocabLevels)
    .where(and(inArray(vocabLevels.word, candidates)));
  if (rows.length === 0) return [];

  const lowest = new Map<string, CefrLevel>();
  for (const row of rows) {
    const current = lowest.get(row.word);
    if (!current || cefrIndex(row.level) < cefrIndex(current)) lowest.set(row.word, row.level);
  }

  const result: WordAboveLevel[] = [];
  for (const token of tokens) {
    const lemma = lemmatize(token);
    const level = lowest.get(token) ?? lowest.get(lemma);
    if (level && cefrIndex(level) > cefrIndex(maxLevel)) {
      result.push({ word: token, lemma, level });
    }
  }
  return result;
}

export async function hasWordlist(db: Db): Promise<boolean> {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(vocabLevels);
  return (row?.n ?? 0) > 0;
}
