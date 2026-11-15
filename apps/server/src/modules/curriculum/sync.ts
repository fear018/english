import { grammarTargetId, vocabTargetId, type UnitFile } from '@engt/shared';
import { and, eq, isNull, notInArray, sql } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { grammarTargets, unitProgress, units, vocabTargets } from '../../db/schema/index.js';

export interface SyncResult {
  units: number;
  grammarTargets: number;
  vocabTargets: number;
  softDeletedTargets: number;
  softDeletedUnits: number;
}

/**
 * Upserts units and targets from validated files (T-14).
 * Targets and units missing from the files are soft-deleted; restored when they reappear.
 * Progress: first sync activates the first unit; later syncs only add locked rows.
 */
export async function syncCurriculum(db: Db, files: UnitFile[]): Promise<SyncResult> {
  return db.transaction(async (tx) => {
    const now = new Date();
    let grammarCount = 0;
    let vocabCount = 0;
    let softDeletedTargets = 0;

    for (const file of files) {
      const unitValues = {
        order: file.order,
        title: file.title,
        level: file.level,
        vlogTheme: file.vlog_theme,
        conversationTopics: file.conversation_topics,
        warmupPrompts: file.warmup_prompts,
        cueCards: file.cue_cards,
        discussionQuestions: file.discussion_questions,
        deletedAt: null,
        updatedAt: now,
      };
      await tx
        .insert(units)
        .values({ id: file.id, ...unitValues })
        .onConflictDoUpdate({ target: units.id, set: unitValues });

      const grammarIds: string[] = [];
      for (const target of file.grammar_targets) {
        const id = grammarTargetId(file.id, target.id);
        grammarIds.push(id);
        const values = {
          name: target.name,
          reference: target.reference,
          description: target.description,
          examples: target.examples,
          detectionHint: target.detection_hint,
          deletedAt: null,
        };
        await tx
          .insert(grammarTargets)
          .values({ id, unitId: file.id, key: target.id, ...values })
          .onConflictDoUpdate({ target: grammarTargets.id, set: values });
      }
      grammarCount += grammarIds.length;

      const vocabIds: string[] = [];
      for (const target of file.vocab_targets) {
        const id = vocabTargetId(file.id, target.lemma, target.pos);
        vocabIds.push(id);
        await tx
          .insert(vocabTargets)
          .values({
            id,
            unitId: file.id,
            lemma: target.lemma,
            pos: target.pos,
            example: target.example,
          })
          .onConflictDoUpdate({
            target: vocabTargets.id,
            set: { example: target.example, deletedAt: null },
          });
      }
      vocabCount += vocabIds.length;

      const deletedGrammar = await tx
        .update(grammarTargets)
        .set({ deletedAt: now })
        .where(
          and(
            eq(grammarTargets.unitId, file.id),
            isNull(grammarTargets.deletedAt),
            notInArray(grammarTargets.id, grammarIds),
          ),
        )
        .returning({ id: grammarTargets.id });
      const deletedVocab = await tx
        .update(vocabTargets)
        .set({ deletedAt: now })
        .where(
          and(
            eq(vocabTargets.unitId, file.id),
            isNull(vocabTargets.deletedAt),
            notInArray(vocabTargets.id, vocabIds),
          ),
        )
        .returning({ id: vocabTargets.id });
      softDeletedTargets += deletedGrammar.length + deletedVocab.length;
    }

    const fileIds = files.map((f) => f.id);
    const deletedUnits = await tx
      .update(units)
      .set({ deletedAt: now })
      .where(
        fileIds.length > 0
          ? and(isNull(units.deletedAt), notInArray(units.id, fileIds))
          : isNull(units.deletedAt),
      )
      .returning({ id: units.id });

    const [progressCount] = await tx.select({ n: sql<number>`count(*)::int` }).from(unitProgress);
    const firstSync = (progressCount?.n ?? 0) === 0;
    const sorted = [...files].sort((a, b) => a.order - b.order);
    for (const [index, file] of sorted.entries()) {
      await tx
        .insert(unitProgress)
        .values({ unitId: file.id, status: firstSync && index === 0 ? 'active' : 'locked' })
        .onConflictDoNothing();
    }
    if (!firstSync) {
      await ensureActiveUnit(tx);
    }

    return {
      units: files.length,
      grammarTargets: grammarCount,
      vocabTargets: vocabCount,
      softDeletedTargets,
      softDeletedUnits: deletedUnits.length,
    };
  });
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * If no unit is active (e.g. all were completed and a new unit was added), activates the first
 * locked unit whose predecessors are all completed.
 */
async function ensureActiveUnit(tx: Tx): Promise<void> {
  const rows = await tx
    .select({ id: units.id, order: units.order, status: unitProgress.status })
    .from(units)
    .innerJoin(unitProgress, eq(unitProgress.unitId, units.id))
    .where(isNull(units.deletedAt))
    .orderBy(units.order);
  if (rows.some((r) => r.status === 'active')) return;
  for (const row of rows) {
    if (row.status === 'completed') continue;
    await tx
      .update(unitProgress)
      .set({ status: 'active', updatedAt: new Date() })
      .where(eq(unitProgress.unitId, row.id));
    return;
  }
}
