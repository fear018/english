import type { ReviewItem } from '@engt/shared';
import { and, asc, eq, lte, sql } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { reviewItems, reviewLogs } from '../../db/schema/index.js';
import { normalize } from '../../lib/text.js';
import type { SessionAnalysisOutput } from '../../prompts/session-analysis.js';
import { schedule, type Grade } from './srs.js';

export type ReviewItemRow = typeof reviewItems.$inferSelect;

export function dedupeKey(text: string): string {
  return normalize(text);
}

/** For correction cards the first line of `back` is the corrected sentence. */
export function toReviewItem(row: ReviewItemRow): ReviewItem {
  return {
    id: row.id,
    type: row.type,
    front: row.front,
    back: row.back,
    answer: row.type === 'correction' ? (row.back.split('\n')[0] ?? null) : null,
    reps: row.reps,
    lapses: row.lapses,
    intervalDays: row.intervalDays,
    dueAt: row.dueAt.toISOString(),
  };
}

async function insertCards(
  db: Db,
  cards: {
    type: 'word' | 'correction';
    front: string;
    back: string;
    sourceSessionId: string | null;
  }[],
): Promise<{ added: number; skipped: number }> {
  if (cards.length === 0) return { added: 0, skipped: 0 };
  const values = cards.map((c) => ({ ...c, dedupeKey: dedupeKey(c.front) }));
  // Keep the first occurrence of each card.
  const byKey = new Map<string, (typeof values)[number]>();
  for (const value of values) {
    const key = `${value.type}|${value.dedupeKey}`;
    if (!byKey.has(key)) byKey.set(key, value);
  }
  const unique = [...byKey.values()];
  const inserted = await db
    .insert(reviewItems)
    .values(unique)
    .onConflictDoNothing({ target: [reviewItems.type, reviewItems.dedupeKey] })
    .returning({ id: reviewItems.id });
  return { added: inserted.length, skipped: cards.length - inserted.length };
}

/** T-41: corrections from the analysis become correction cards (no duplicates). */
export async function addCorrectionCards(
  db: Db,
  sessionId: string,
  analysis: SessionAnalysisOutput,
): Promise<{ added: number; skipped: number }> {
  return insertCards(
    db,
    analysis.errors.map((e) => ({
      type: 'correction' as const,
      front: e.original,
      back: `${e.corrected}\n${e.explanation}`,
      sourceSessionId: sessionId,
    })),
  );
}

/** T-41: words selected in the report become word cards (no duplicates). */
export async function addWordCards(
  db: Db,
  sessionId: string,
  words: { word: string; meaning: string; example: string }[],
): Promise<{ added: number; skipped: number }> {
  return insertCards(
    db,
    words.map((w) => ({
      type: 'word' as const,
      front: w.word,
      back: `${w.meaning}\nExample: ${w.example}`,
      sourceSessionId: sessionId,
    })),
  );
}

/** A word tapped in a story reader becomes a word card (no duplicates). */
export async function addStoryWordCard(
  db: Db,
  word: { lemma: string; meaning: string; ru: string; example: string },
): Promise<{ added: number; skipped: number }> {
  return insertCards(db, [
    {
      type: 'word',
      front: word.lemma,
      back: `${word.meaning} (${word.ru})\nExample: ${word.example}`,
      sourceSessionId: null,
    },
  ]);
}

export async function listDue(db: Db, now: Date, limit = 50): Promise<ReviewItemRow[]> {
  return db
    .select()
    .from(reviewItems)
    .where(lte(reviewItems.dueAt, now))
    .orderBy(asc(reviewItems.dueAt))
    .limit(limit);
}

export async function reviewCounts(db: Db, now: Date): Promise<{ due: number; total: number }> {
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      due: sql<number>`count(*) filter (where ${lte(reviewItems.dueAt, now)})::int`,
    })
    .from(reviewItems);
  return { due: row?.due ?? 0, total: row?.total ?? 0 };
}

export async function gradeItem(
  db: Db,
  id: string,
  grade: Grade,
  now: Date = new Date(),
): Promise<ReviewItemRow | null> {
  return db.transaction(async (tx) => {
    const [item] = await tx.select().from(reviewItems).where(eq(reviewItems.id, id));
    if (!item) return null;
    const next = schedule(item, grade, now);
    const [updated] = await tx
      .update(reviewItems)
      .set(next)
      .where(and(eq(reviewItems.id, id)))
      .returning();
    await tx.insert(reviewLogs).values({ reviewItemId: id, grade, reviewedAt: now });
    return updated ?? null;
  });
}

export async function sessionWordCards(db: Db, sessionId: string): Promise<string[]> {
  const rows = await db
    .select({ front: reviewItems.front })
    .from(reviewItems)
    .where(and(eq(reviewItems.sourceSessionId, sessionId), eq(reviewItems.type, 'word')));
  return rows.map((r) => r.front);
}
