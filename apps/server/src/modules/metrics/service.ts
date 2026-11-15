import { and, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { sessionMetrics, targetUsages } from '../../db/schema/index.js';
import { listSessionHints } from '../hints/repository.js';
import { listUtterances } from '../sessions/repository.js';
import { computeSessionMetrics, type SessionMetricsValues } from './compute.js';

export type MetricsRow = typeof sessionMetrics.$inferSelect;

export async function computeAndStoreMetrics(
  db: Db,
  sessionId: string,
  errorCount: number,
  estimatedBand: number | null = null,
): Promise<SessionMetricsValues> {
  const utterances = (await listUtterances(db, sessionId)).filter((u) => u.speaker === 'user');
  const hints = await listSessionHints(db, sessionId);
  const grammar = await db
    .select({ correct: targetUsages.correct })
    .from(targetUsages)
    .where(and(eq(targetUsages.sessionId, sessionId), eq(targetUsages.targetType, 'grammar')));
  const values = computeSessionMetrics({
    userUtterances: utterances.map((u) => ({
      text: u.text,
      startMs: u.startMs,
      endMs: u.endMs,
      words: u.words,
      phase: u.phase,
    })),
    errorCount,
    hintLevels: hints.map((h) => h.level),
    grammarUsages: grammar,
    estimatedBand,
  });
  await db
    .insert(sessionMetrics)
    .values({ sessionId, ...values })
    .onConflictDoUpdate({ target: sessionMetrics.sessionId, set: values });
  return values;
}

export async function getMetrics(db: Db, sessionId: string): Promise<MetricsRow | null> {
  const [row] = await db
    .select()
    .from(sessionMetrics)
    .where(eq(sessionMetrics.sessionId, sessionId));
  return row ?? null;
}
