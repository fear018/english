import { and, desc, eq, isNull } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import {
  learnerProfile,
  sessionAnalyses,
  sessions,
  unitProgress,
  units,
  type RecurringError,
} from '../../db/schema/index.js';
import {
  evaluateUnitCompletion,
  nextUnitToUnlock,
  type CompletionRules,
} from '../units/completion.js';
import { getUnitDetail } from '../units/repository.js';

export interface ProgressUpdate {
  completed: boolean;
  unlockedUnitId: string | null;
}

/** Recomputes completion of a unit (R-30) and unlocks the next one (R-31). T-38. */
export async function updateUnitProgress(
  db: Db,
  rules: CompletionRules,
  unitId: string,
): Promise<ProgressUpdate> {
  const unit = await getUnitDetail(db, rules, unitId);
  if (!unit) return { completed: false, unlockedUnitId: null };

  await db
    .update(unitProgress)
    .set({ practiceSessions: unit.progress.practiceSessions, updatedAt: new Date() })
    .where(eq(unitProgress.unitId, unitId));

  if (unit.status === 'completed') return { completed: false, unlockedUnitId: null };
  const result = evaluateUnitCompletion(
    {
      grammarTargetIds: unit.grammar.map((g) => g.id),
      vocabTargetIds: unit.vocab.map((v) => v.id),
      grammarCorrect: unit.progress.grammarCorrect,
      vocabUsed: unit.progress.vocabUsed,
      practiceSessions: unit.progress.practiceSessions,
    },
    rules,
  );
  if (!result.complete) return { completed: false, unlockedUnitId: null };

  return db.transaction(async (tx) => {
    await tx
      .update(unitProgress)
      .set({ status: 'completed', completedAt: new Date(), updatedAt: new Date() })
      .where(eq(unitProgress.unitId, unitId));
    const all = await tx
      .select({ id: units.id, order: units.order, status: unitProgress.status })
      .from(units)
      .innerJoin(unitProgress, eq(unitProgress.unitId, units.id))
      .where(isNull(units.deletedAt));
    const nextId = nextUnitToUnlock(
      all.map((u) => (u.id === unitId ? { ...u, status: 'completed' as const } : u)),
      unitId,
    );
    if (nextId) {
      await tx
        .update(unitProgress)
        .set({ status: 'active', updatedAt: new Date() })
        .where(eq(unitProgress.unitId, nextId));
    }
    return { completed: true, unlockedUnitId: nextId };
  });
}

export interface ProfileOptions {
  /** Analyses considered (most recent first). */
  recentSessions: number;
  topCategories: number;
  examplesPerCategory: number;
}

/** Aggregates recurring error categories across recent analyses (T-38), used by T-23. */
export async function updateLearnerProfile(
  db: Db,
  options: ProfileOptions = { recentSessions: 10, topCategories: 5, examplesPerCategory: 2 },
): Promise<RecurringError[]> {
  const rows = await db
    .select({ errors: sessionAnalyses.errors })
    .from(sessionAnalyses)
    .innerJoin(sessions, eq(sessions.id, sessionAnalyses.sessionId))
    .where(and(eq(sessionAnalyses.status, 'done')))
    .orderBy(desc(sessions.startedAt))
    .limit(options.recentSessions);

  const byCategory = new Map<string, RecurringError>();
  for (const row of rows) {
    for (const error of row.errors) {
      const category = error.category.trim().toLowerCase() || 'other';
      const entry = byCategory.get(category) ?? { category, count: 0, examples: [] };
      entry.count += 1;
      if (entry.examples.length < options.examplesPerCategory) {
        entry.examples.push({ original: error.original, corrected: error.corrected });
      }
      byCategory.set(category, entry);
    }
  }
  const recurring = [...byCategory.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, options.topCategories);

  await db
    .insert(learnerProfile)
    .values({ id: 1, recurringErrors: recurring, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: learnerProfile.id,
      set: { recurringErrors: recurring, updatedAt: new Date() },
    });
  return recurring;
}
