import {
  knowledgeResponseSchema,
  type CefrSession,
  type KnowledgeCard,
  type KnowledgeGrammar,
  type KnowledgeWord,
} from '@engt/shared';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { AppConfig } from '../../config/index.js';
import type { Db } from '../../db/client.js';
import {
  grammarTargets,
  reviewItems,
  sessions,
  targetUsages,
  units,
  utterances,
  vocabLevels,
  vocabTargets,
} from '../../db/schema/index.js';
import { lemmatize, STOPWORDS, tokenize } from '../../lib/text.js';
import { cefrIndex, type CefrLevel } from '../wordlist/wordlist.js';
import { cardStrength, cefrDistribution, grammarStatus } from './compute.js';

const MAX_CEFR_SESSIONS = 60;
const EXAMPLES_PER_TARGET = 3;

/** Content words (tokens with their lemmas) of a text. */
function contentWords(text: string): { token: string; lemma: string }[] {
  return tokenize(text)
    .filter((t) => !STOPWORDS.has(t) && /^[a-z]+$/.test(t))
    .map((token) => ({ token, lemma: lemmatize(token) }))
    .filter((w) => !STOPWORDS.has(w.lemma));
}

/** Grammar map, vocabulary and CEFR range across all sessions. */
export const knowledgeRoutes: FastifyPluginAsyncZod<{ db: Db; config: AppConfig }> = (
  app,
  { db, config },
) => {
  app.get(
    '/api/knowledge',
    { schema: { response: { 200: knowledgeResponseSchema } } },
    async () => {
      const required = config.thresholds.unitGrammarCorrectMin;

      /* ---------- grammar map ---------- */
      const grammarRows = await db
        .select({ target: grammarTargets, unitOrder: units.order, unitTitle: units.title })
        .from(grammarTargets)
        .innerJoin(units, eq(units.id, grammarTargets.unitId))
        .where(and(isNull(grammarTargets.deletedAt), isNull(units.deletedAt)))
        .orderBy(asc(units.order), asc(grammarTargets.id));
      const usageRows = await db
        .select({
          targetId: targetUsages.targetId,
          targetType: targetUsages.targetType,
          correct: targetUsages.correct,
          excerpt: targetUsages.excerpt,
          createdAt: targetUsages.createdAt,
        })
        .from(targetUsages)
        .orderBy(desc(targetUsages.createdAt));
      const usagesByTarget = new Map<string, typeof usageRows>();
      for (const row of usageRows) {
        const list = usagesByTarget.get(row.targetId) ?? [];
        list.push(row);
        usagesByTarget.set(row.targetId, list);
      }

      const grammar: KnowledgeGrammar[] = grammarRows.map(({ target, unitOrder, unitTitle }) => {
        const uses = usagesByTarget.get(target.id) ?? [];
        const correct = uses.filter((u) => u.correct).length;
        return {
          id: target.id,
          unitId: target.unitId,
          unitOrder,
          unitTitle,
          name: target.name,
          reference: target.reference,
          description: target.description,
          status: grammarStatus(correct, uses.length, required),
          correct,
          total: uses.length,
          accuracy: uses.length > 0 ? Math.round((correct / uses.length) * 1000) / 1000 : null,
          required,
          examples: uses.slice(0, EXAMPLES_PER_TARGET).map((u) => ({
            excerpt: u.excerpt,
            correct: u.correct,
            at: u.createdAt.toISOString(),
          })),
        };
      });

      /* ---------- word list levels ---------- */
      const levelRows = await db
        .select({ word: vocabLevels.word, level: vocabLevels.level })
        .from(vocabLevels);
      const lowest = new Map<string, CefrLevel>();
      for (const row of levelRows) {
        const current = lowest.get(row.word);
        if (!current || cefrIndex(row.level) < cefrIndex(current)) lowest.set(row.word, row.level);
      }
      const levelOf = (word: string) => lowest.get(word);

      /* ---------- target vocabulary ---------- */
      const vocabRows = await db
        .select({ target: vocabTargets, unitOrder: units.order, unitTitle: units.title })
        .from(vocabTargets)
        .innerJoin(units, eq(units.id, vocabTargets.unitId))
        .where(and(isNull(vocabTargets.deletedAt), isNull(units.deletedAt)))
        .orderBy(asc(units.order), asc(vocabTargets.lemma));
      const words: KnowledgeWord[] = vocabRows.map(({ target, unitOrder, unitTitle }) => {
        const uses = usagesByTarget.get(target.id) ?? [];
        return {
          id: target.id,
          unitId: target.unitId,
          unitOrder,
          unitTitle,
          lemma: target.lemma,
          pos: target.pos,
          uses: uses.length,
          lastExcerpt: uses[0]?.excerpt ?? null,
          level: levelOf(target.lemma) ?? null,
        };
      });

      /* ---------- review words ---------- */
      const cardRows = await db
        .select()
        .from(reviewItems)
        .where(eq(reviewItems.type, 'word'))
        .orderBy(asc(reviewItems.front));
      const cards: KnowledgeCard[] = cardRows.map((row) => ({
        id: row.id,
        word: row.front,
        meaning: row.back.split('\n')[0] ?? '',
        strength: cardStrength(row.reps, row.intervalDays),
        intervalDays: row.intervalDays,
        reps: row.reps,
      }));

      /* ---------- CEFR range per session ---------- */
      let cefrSessions: CefrSession[] = [];
      if (lowest.size > 0) {
        const sessionRows = await db
          .select({ id: sessions.id, startedAt: sessions.startedAt, mode: sessions.mode })
          .from(sessions)
          .where(
            and(eq(sessions.status, 'ended'), inArray(sessions.mode, ['practice', 'vlog_record'])),
          )
          .orderBy(desc(sessions.startedAt))
          .limit(MAX_CEFR_SESSIONS);
        const ids = sessionRows.map((s) => s.id);
        const userUtterances =
          ids.length > 0
            ? await db
                .select({ sessionId: utterances.sessionId, text: utterances.text })
                .from(utterances)
                .where(and(inArray(utterances.sessionId, ids), eq(utterances.speaker, 'user')))
            : [];
        const textBySession = new Map<string, string[]>();
        for (const u of userUtterances) {
          const list = textBySession.get(u.sessionId) ?? [];
          list.push(u.text);
          textBySession.set(u.sessionId, list);
        }
        cefrSessions = sessionRows
          .map((s) => {
            const { bands, unlisted } = cefrDistribution(
              contentWords((textBySession.get(s.id) ?? []).join(' ')),
              levelOf,
            );
            return {
              sessionId: s.id,
              startedAt: s.startedAt.toISOString(),
              mode: s.mode === 'vlog_record' ? ('vlog_record' as const) : ('practice' as const),
              bands,
              unlisted,
            };
          })
          .filter((s) => Object.values(s.bands).some((n) => n > 0))
          .reverse();
      }

      return {
        grammar,
        words,
        cards,
        cefr: { available: lowest.size > 0, sessions: cefrSessions },
      };
    },
  );

  return Promise.resolve();
};
