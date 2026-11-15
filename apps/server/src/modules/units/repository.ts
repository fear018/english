import type { GrammarTarget, UnitDetail, UnitSummary, VocabTarget } from '@engt/shared';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import {
  grammarTargets,
  sessions,
  targetUsages,
  unitProgress,
  units,
  vocabTargets,
} from '../../db/schema/index.js';
import type { CompletionRules } from './completion.js';

export interface UnitStats {
  practiceSessions: number;
  grammarCorrect: Record<string, number>;
  vocabUsed: string[];
}

/** Ended practice sessions, correct grammar uses and used vocab per unit. */
export async function loadUnitStats(db: Db, unitIds: string[]): Promise<Map<string, UnitStats>> {
  const stats = new Map<string, UnitStats>();
  for (const id of unitIds)
    stats.set(id, { practiceSessions: 0, grammarCorrect: {}, vocabUsed: [] });
  if (unitIds.length === 0) return stats;

  const sessionRows = await db
    .select({ unitId: sessions.unitId, n: sql<number>`count(*)::int` })
    .from(sessions)
    .where(
      and(
        inArray(sessions.unitId, unitIds),
        eq(sessions.mode, 'practice'),
        eq(sessions.status, 'ended'),
        // Story retellings practise the language but do not count as unit sessions.
        isNull(sessions.storyId),
      ),
    )
    .groupBy(sessions.unitId);
  for (const row of sessionRows) {
    const entry = stats.get(row.unitId);
    if (entry) entry.practiceSessions = row.n;
  }

  const grammarRows = await db
    .select({
      unitId: sessions.unitId,
      targetId: targetUsages.targetId,
      n: sql<number>`count(*)::int`,
    })
    .from(targetUsages)
    .innerJoin(sessions, eq(sessions.id, targetUsages.sessionId))
    .where(
      and(
        inArray(sessions.unitId, unitIds),
        eq(targetUsages.targetType, 'grammar'),
        eq(targetUsages.correct, true),
      ),
    )
    .groupBy(sessions.unitId, targetUsages.targetId);
  for (const row of grammarRows) {
    const entry = stats.get(row.unitId);
    if (entry) entry.grammarCorrect[row.targetId] = row.n;
  }

  const vocabRows = await db
    .selectDistinct({ unitId: sessions.unitId, targetId: targetUsages.targetId })
    .from(targetUsages)
    .innerJoin(sessions, eq(sessions.id, targetUsages.sessionId))
    .where(and(inArray(sessions.unitId, unitIds), eq(targetUsages.targetType, 'vocab')));
  for (const row of vocabRows) {
    stats.get(row.unitId)?.vocabUsed.push(row.targetId);
  }

  return stats;
}

async function activeTargets(db: Db, unitIds: string[]) {
  if (unitIds.length === 0) return { grammar: [], vocab: [] };
  const grammar = await db
    .select()
    .from(grammarTargets)
    .where(and(inArray(grammarTargets.unitId, unitIds), isNull(grammarTargets.deletedAt)))
    .orderBy(asc(grammarTargets.id));
  const vocab = await db
    .select()
    .from(vocabTargets)
    .where(and(inArray(vocabTargets.unitId, unitIds), isNull(vocabTargets.deletedAt)))
    .orderBy(asc(vocabTargets.id));
  return { grammar, vocab };
}

function toGrammar(row: typeof grammarTargets.$inferSelect): GrammarTarget {
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    reference: row.reference,
    description: row.description,
    examples: row.examples,
    detectionHint: row.detectionHint,
  };
}

function toVocab(row: typeof vocabTargets.$inferSelect): VocabTarget {
  return { id: row.id, lemma: row.lemma, pos: row.pos, example: row.example };
}

export interface UnitWithTargets {
  summary: UnitSummary;
  detail: UnitDetail;
}

/** All non-deleted units with targets, status and progress, ordered. */
export async function listUnitsWithTargets(
  db: Db,
  rules: CompletionRules,
  onlyUnitId?: string,
): Promise<UnitWithTargets[]> {
  const unitRows = await db
    .select({ unit: units, progress: unitProgress })
    .from(units)
    .leftJoin(unitProgress, eq(unitProgress.unitId, units.id))
    .where(
      onlyUnitId ? and(isNull(units.deletedAt), eq(units.id, onlyUnitId)) : isNull(units.deletedAt),
    )
    .orderBy(asc(units.order));
  const ids = unitRows.map((r) => r.unit.id);
  const { grammar, vocab } = await activeTargets(db, ids);
  const stats = await loadUnitStats(db, ids);

  return unitRows.map(({ unit, progress }) => {
    const unitGrammar = grammar.filter((g) => g.unitId === unit.id).map(toGrammar);
    const unitVocab = vocab.filter((v) => v.unitId === unit.id).map(toVocab);
    const unitStats = stats.get(unit.id) ?? {
      practiceSessions: 0,
      grammarCorrect: {},
      vocabUsed: [],
    };
    const vocabIds = new Set(unitVocab.map((v) => v.id));
    const vocabUsed = unitStats.vocabUsed.filter((id) => vocabIds.has(id));
    const grammarIds = new Set(unitGrammar.map((g) => g.id));
    const grammarCorrect = Object.fromEntries(
      Object.entries(unitStats.grammarCorrect).filter(([id]) => grammarIds.has(id)),
    );
    const summary: UnitSummary = {
      id: unit.id,
      order: unit.order,
      title: unit.title,
      level: unit.level,
      vlogTheme: unit.vlogTheme,
      status: progress?.status ?? 'locked',
      grammarTargets: unitGrammar.map((g) => ({ id: g.id, name: g.name })),
      vocabCount: unitVocab.length,
      progress: {
        practiceSessions: unitStats.practiceSessions,
        grammarCorrect,
        vocabUsed,
        vocabCoverage: unitVocab.length === 0 ? 0 : vocabUsed.length / unitVocab.length,
        completedAt: progress?.completedAt?.toISOString() ?? null,
      },
      requirements: {
        grammarCorrectMin: rules.grammarCorrectMin,
        vocabCoverageMin: rules.vocabCoverageMin,
        practiceSessionsMin: rules.practiceSessionsMin,
      },
    };
    return {
      summary,
      detail: {
        ...summary,
        conversationTopics: unit.conversationTopics,
        warmupPrompts: unit.warmupPrompts,
        cueCards: unit.cueCards,
        discussionQuestions: unit.discussionQuestions,
        grammar: unitGrammar,
        vocab: unitVocab,
      },
    };
  });
}

export async function getUnitDetail(
  db: Db,
  rules: CompletionRules,
  unitId: string,
): Promise<UnitDetail | null> {
  const [unit] = await listUnitsWithTargets(db, rules, unitId);
  return unit?.detail ?? null;
}

export async function getActiveUnitId(db: Db): Promise<string | null> {
  const [row] = await db
    .select({ id: units.id })
    .from(units)
    .innerJoin(unitProgress, eq(unitProgress.unitId, units.id))
    .where(and(isNull(units.deletedAt), eq(unitProgress.status, 'active')))
    .orderBy(asc(units.order))
    .limit(1);
  return row?.id ?? null;
}
