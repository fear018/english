import { eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { learnerProfile, targetUsages, type RecurringError } from '../../db/schema/index.js';

export type TargetUsageRow = typeof targetUsages.$inferSelect;

export async function insertTargetUsages(
  db: Db,
  rows: {
    sessionId: string;
    utteranceId: string;
    targetType: 'grammar' | 'vocab';
    targetId: string;
    correct: boolean;
    excerpt: string;
  }[],
): Promise<TargetUsageRow[]> {
  if (rows.length === 0) return [];
  return db.insert(targetUsages).values(rows).returning();
}

export async function listSessionUsages(db: Db, sessionId: string): Promise<TargetUsageRow[]> {
  return db.select().from(targetUsages).where(eq(targetUsages.sessionId, sessionId));
}

export async function getRecurringErrors(db: Db): Promise<RecurringError[]> {
  const [row] = await db.select().from(learnerProfile).where(eq(learnerProfile.id, 1));
  return row?.recurringErrors ?? [];
}
