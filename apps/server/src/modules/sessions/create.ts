import type { CreateSessionBody } from '@engt/shared';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { AppConfig } from '../../config/index.js';
import type { Db } from '../../db/client.js';
import { hints, sessions, unitProgress, units } from '../../db/schema/index.js';
import { AppError } from '../../lib/errors.js';
import { computeFading } from '../hints/fading.js';
import { getSettings } from '../settings/repository.js';
import { createSession, getSession, type SessionRow } from './repository.js';

/** Level 3 hints shown per ended practice session, newest first. */
async function l3History(db: Db, limit: number, unitId?: string): Promise<number[]> {
  const rows = await db
    .select({
      id: sessions.id,
      l3: sql<number>`count(${hints.id}) filter (where ${hints.level} = 3)::int`,
    })
    .from(sessions)
    .leftJoin(hints, eq(hints.sessionId, sessions.id))
    .where(
      and(
        eq(sessions.mode, 'practice'),
        eq(sessions.status, 'ended'),
        unitId ? eq(sessions.unitId, unitId) : undefined,
      ),
    )
    .groupBy(sessions.id, sessions.startedAt)
    .orderBy(desc(sessions.startedAt))
    .limit(limit);
  return rows.map((r) => r.l3);
}

/**
 * Topic of the next practice session: the unit's Part 2 cue cards in rotation (the topic is the
 * card title), or the conversation topics for units without cards.
 */
export async function pickPracticeTopic(db: Db, unitId: string): Promise<string> {
  const [unit] = await db
    .select({ topics: units.conversationTopics, cards: units.cueCards })
    .from(units)
    .where(eq(units.id, unitId));
  const cards = unit?.cards ?? [];
  const topics = cards.length > 0 ? cards.map((c) => c.title) : (unit?.topics ?? []);
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(sessions)
    .where(
      and(eq(sessions.unitId, unitId), eq(sessions.mode, 'practice'), eq(sessions.status, 'ended')),
    );
  return topics[(row?.n ?? 0) % Math.max(1, topics.length)] ?? 'everyday life';
}

/** Validates the unit and mode, computes fading (T-33) and creates the session. */
export async function createSessionForUnit(
  db: Db,
  config: AppConfig,
  body: CreateSessionBody,
): Promise<SessionRow> {
  const [unit] = await db
    .select({ id: units.id, deletedAt: units.deletedAt, status: unitProgress.status })
    .from(units)
    .leftJoin(unitProgress, eq(unitProgress.unitId, units.id))
    .where(eq(units.id, body.unitId));
  if (!unit || unit.deletedAt) throw AppError.notFound(`Unit ${body.unitId} not found`);
  // R-31: practice and vlog are available from the start of a unit (active) and after completion.
  if (unit.status !== 'active' && unit.status !== 'completed') {
    throw AppError.badRequest('This unit is locked. Complete the previous unit first.');
  }

  if (body.prepSessionId) {
    const prep = await getSession(db, body.prepSessionId);
    if (!prep || prep.mode !== 'vlog_prep' || prep.unitId !== body.unitId) {
      throw AppError.badRequest('prepSessionId must be a vlog prep session of the same unit');
    }
  }

  const settings = await getSettings(db);
  const t = config.thresholds;
  let fading = { effectiveMaxL3: settings.maxL3Hints, l3ManualOnly: false };
  if (body.mode === 'practice') {
    fading = computeFading(
      {
        settingsMaxL3: settings.maxL3Hints,
        unitHistory: await l3History(db, t.fadingReducedLookbackSessions, body.unitId),
        overallHistory: await l3History(db, t.fadingManualOnlyLookbackSessions),
      },
      {
        reducedL3Cap: t.fadingReducedL3Cap,
        reducedLookbackSessions: t.fadingReducedLookbackSessions,
        reducedMaxL3PerSession: t.fadingReducedMaxL3PerSession,
        manualOnlyLookbackSessions: t.fadingManualOnlyLookbackSessions,
      },
    );
  }

  return createSession(db, {
    mode: body.mode,
    unitId: body.unitId,
    prepSessionId: body.prepSessionId,
    effectiveMaxL3: fading.effectiveMaxL3,
    l3ManualOnly: fading.l3ManualOnly,
    ...(body.mode === 'practice' ? { topic: await pickPracticeTopic(db, body.unitId) } : {}),
  });
}
