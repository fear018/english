import { sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../../db/client.js';
import { vocabLevels } from '../../db/schema/index.js';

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
