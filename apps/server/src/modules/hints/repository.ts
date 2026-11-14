import type { HintLevel, HintStatusValue } from '@engt/shared';
import { asc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { hints } from '../../db/schema/index.js';

export type HintRow = typeof hints.$inferSelect;

export async function insertHint(
  db: Db,
  values: {
    sessionId: string;
    turnIndex: number;
    level: HintLevel;
    text: string;
    targetIds: string[];
    trigger: 'silence' | 'manual';
  },
): Promise<HintRow> {
  const [row] = await db.insert(hints).values(values).returning();
  if (!row) throw new Error('Hint insert returned no row');
  return row;
}

export async function resolveHintRow(
  db: Db,
  id: string,
  status: Exclude<HintStatusValue, 'active'>,
  utteranceId: string,
): Promise<void> {
  await db
    .update(hints)
    .set({ status, utteranceId, resolvedAt: new Date() })
    .where(eq(hints.id, id));
}

export async function listSessionHints(db: Db, sessionId: string): Promise<HintRow[]> {
  return db.select().from(hints).where(eq(hints.sessionId, sessionId)).orderBy(asc(hints.shownAt));
}
