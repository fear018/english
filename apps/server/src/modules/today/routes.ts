import { progressResponseSchema, todayResponseSchema, type ProgressPoint } from '@engt/shared';
import { and, asc, eq, gte, inArray } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { AppConfig } from '../../config/index.js';
import type { Db } from '../../db/client.js';
import { reviewLogs, sessionMetrics, sessions, units } from '../../db/schema/index.js';
import { reviewCounts } from '../review/service.js';
import { getSettings } from '../settings/repository.js';
import { completionRules } from '../units/routes.js';
import { listUnitsWithTargets } from '../units/repository.js';
import { isoWeekday, localDateKey, plannedActivity, startOfIsoWeek, streak } from './plan.js';

export const todayRoutes: FastifyPluginAsyncZod<{ db: Db; config: AppConfig }> = (
  app,
  { db, config },
) => {
  const rules = completionRules(config);

  /** Metrics over time for practice and vlogs (T-50). */
  app.get('/api/progress', { schema: { response: { 200: progressResponseSchema } } }, async () => {
    const rows = await db
      .select({ session: sessions, metrics: sessionMetrics, unitTitle: units.title })
      .from(sessions)
      .innerJoin(sessionMetrics, eq(sessionMetrics.sessionId, sessions.id))
      .innerJoin(units, eq(units.id, sessions.unitId))
      .where(and(eq(sessions.status, 'ended'), inArray(sessions.mode, ['practice', 'vlog_record'])))
      .orderBy(asc(sessions.startedAt));
    const points: ProgressPoint[] = rows.map(({ session, metrics, unitTitle }) => ({
      sessionId: session.id,
      mode: session.mode === 'vlog_record' ? 'vlog_record' : 'practice',
      startedAt: session.startedAt.toISOString(),
      unitTitle,
      metrics: {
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
      },
    }));
    const vlogs = points.filter((p) => p.mode === 'vlog_record');
    const first = vlogs[0];
    const latest = vlogs.at(-1);
    return {
      points,
      vlogComparison: first && latest && vlogs.length >= 2 ? { first, latest } : null,
    };
  });

  /** One place to start the day (T-51). */
  app.get('/api/today', { schema: { response: { 200: todayResponseSchema } } }, async () => {
    const now = new Date();
    const settings = await getSettings(db);
    const unitList = await listUnitsWithTargets(db, rules);
    const active =
      unitList.find((u) => u.summary.status === 'active')?.summary ??
      unitList.filter((u) => u.summary.status === 'completed').at(-1)?.summary ??
      null;

    const since = new Date(now);
    since.setDate(since.getDate() - 400);
    const ended = await db
      .select({ mode: sessions.mode, startedAt: sessions.startedAt })
      .from(sessions)
      .where(and(eq(sessions.status, 'ended'), gte(sessions.startedAt, since)));
    const reviews = await db
      .select({ at: reviewLogs.reviewedAt })
      .from(reviewLogs)
      .where(gte(reviewLogs.reviewedAt, since));
    const activeDays = [
      ...ended.map((s) => localDateKey(s.startedAt)),
      ...reviews.map((r) => localDateKey(r.at)),
    ];
    const todayKey = localDateKey(now);
    const weekStart = startOfIsoWeek(now);
    const weekday = isoWeekday(now);

    return {
      unit: active,
      plan: plannedActivity(weekday, settings),
      weekday,
      practicedToday: ended.some(
        (s) => s.mode === 'practice' && localDateKey(s.startedAt) === todayKey,
      ),
      vlogDoneThisWeek: ended.some((s) => s.mode === 'vlog_record' && s.startedAt >= weekStart),
      dueReviews: (await reviewCounts(db, now)).due,
      streakDays: streak(activeDays, now),
    };
  });

  return Promise.resolve();
};
