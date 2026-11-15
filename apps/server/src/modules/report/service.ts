import type { SessionReport } from '@engt/shared';
import { eq } from 'drizzle-orm';
import { stories } from '../../db/schema/index.js';
import { containsPhrase, textSequence } from '../stories/coverage.js';
import type { Db } from '../../db/client.js';
import { getAnalysis } from '../analysis/service.js';
import { listSessionHints } from '../hints/repository.js';
import { getMetrics } from '../metrics/service.js';
import { sessionWordCards } from '../review/service.js';
import { getSessionDetail } from '../sessions/repository.js';
import { getRecurringErrors, listSessionUsages } from '../targets/repository.js';
import type { CompletionRules } from '../units/completion.js';
import { getUnitDetail } from '../units/repository.js';

type HintCounts = SessionReport['hints']['byLevel']['1'];

/** Everything the report screen needs (T-39). */
export async function buildSessionReport(
  db: Db,
  rules: CompletionRules,
  sessionId: string,
): Promise<SessionReport | null> {
  const detail = await getSessionDetail(db, sessionId);
  if (!detail) return null;
  const { utterances, ...session } = detail;
  const [unit, analysis, metrics, hints, usages, recurring, wordsInReview] = await Promise.all([
    getUnitDetail(db, rules, session.unitId),
    getAnalysis(db, sessionId),
    getMetrics(db, sessionId),
    listSessionHints(db, sessionId),
    listSessionUsages(db, sessionId),
    getRecurringErrors(db),
    sessionWordCards(db, sessionId),
  ]);

  const empty = (): HintCounts => ({ used: 0, partial: 0, ignored: 0, active: 0 });
  const byLevel = { '1': empty(), '2': empty(), '3': empty() };
  for (const hint of hints) {
    const key = String(Math.min(3, Math.max(1, hint.level))) as '1' | '2' | '3';
    byLevel[key][hint.status] += 1;
  }

  const grammar = (unit?.grammar ?? []).map((g) => {
    const rows = usages.filter((u) => u.targetType === 'grammar' && u.targetId === g.id);
    return {
      id: g.id,
      name: g.name,
      correct: rows.filter((r) => r.correct).length,
      total: rows.length,
    };
  });
  let story: SessionReport['story'] = null;
  if (session.storyId) {
    const [row] = await db.select().from(stories).where(eq(stories.id, session.storyId));
    if (row) {
      const said = textSequence(
        utterances
          .filter((u) => u.speaker === 'user')
          .map((u) => u.text)
          .join(' '),
      );
      story = {
        id: row.id,
        title: row.title,
        words: row.glossary.map((g) => ({
          lemma: g.lemma,
          used: containsPhrase(said, g.lemma) || containsPhrase(said, g.text),
        })),
      };
    }
  }

  const usedVocab = new Set(usages.filter((u) => u.targetType === 'vocab').map((u) => u.targetId));
  const vocab = (unit?.vocab ?? []).map((v) => ({
    id: v.id,
    lemma: v.lemma,
    used: usedVocab.has(v.id),
  }));

  return {
    session,
    story,
    unit: {
      id: session.unitId,
      title: unit?.title ?? session.unitId,
      status: unit?.status ?? 'locked',
    },
    analysis: analysis
      ? {
          status: analysis.status,
          errors: analysis.errors,
          rewrites: analysis.rewrites,
          newVocab: analysis.newVocab,
          cleanedTranscript: analysis.cleanedTranscript,
          criteria: analysis.criteria ?? null,
        }
      : null,
    metrics: metrics
      ? {
          speakingMs: metrics.speakingMs,
          words: metrics.words,
          wpm: metrics.wpm,
          uniqueLemmas: metrics.uniqueLemmas,
          errorsPer100: metrics.errorsPer100,
          l3Share: metrics.l3Share,
          targetAccuracy: metrics.targetAccuracy,
          avgAnswerWords: metrics.avgAnswerWords,
          longestAnswerWords: metrics.longestAnswerWords,
          monologueWords: metrics.monologueWords,
          monologueMs: metrics.monologueMs,
          estimatedBand: metrics.estimatedBand,
        }
      : null,
    hints: { total: hints.length, byLevel },
    targets: { grammar, vocab },
    recurringErrors: recurring.slice(0, 3),
    wordsInReview,
    utterances,
  };
}
