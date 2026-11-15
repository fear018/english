import type { Session, SessionDetail, SessionMode, Utterance } from '@engt/shared';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { sessions, utterances, type WordTiming } from '../../db/schema/index.js';

export type SessionRow = typeof sessions.$inferSelect;
export type UtteranceRow = typeof utterances.$inferSelect;

export function toSession(row: SessionRow): Session {
  return {
    id: row.id,
    mode: row.mode,
    unitId: row.unitId,
    status: row.status,
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt?.toISOString() ?? null,
    prepSessionId: row.prepSessionId,
    effectiveMaxL3: row.effectiveMaxL3,
    l3ManualOnly: row.l3ManualOnly,
    topic: row.topic,
    storyId: row.storyId,
  };
}

export function toUtterance(row: UtteranceRow): Utterance {
  return {
    id: row.id,
    speaker: row.speaker,
    turnIndex: row.turnIndex,
    text: row.text,
    startMs: row.startMs,
    endMs: row.endMs,
    phase: row.phase,
  };
}

export async function createSession(
  db: Db,
  values: {
    mode: SessionMode;
    unitId: string;
    prepSessionId?: string | undefined;
    effectiveMaxL3?: number;
    l3ManualOnly?: boolean;
    topic?: string;
    storyId?: string;
  },
): Promise<SessionRow> {
  const [row] = await db
    .insert(sessions)
    .values({
      mode: values.mode,
      unitId: values.unitId,
      prepSessionId: values.prepSessionId ?? null,
      effectiveMaxL3: values.effectiveMaxL3 ?? null,
      l3ManualOnly: values.l3ManualOnly ?? false,
      topic: values.topic ?? null,
      storyId: values.storyId ?? null,
    })
    .returning();
  if (!row) throw new Error('Session insert returned no row');
  return row;
}

export async function getSession(db: Db, id: string): Promise<SessionRow | null> {
  const [row] = await db.select().from(sessions).where(eq(sessions.id, id));
  return row ?? null;
}

export async function getSessionDetail(db: Db, id: string): Promise<SessionDetail | null> {
  const row = await getSession(db, id);
  if (!row) return null;
  const rows = await listUtterances(db, id);
  return { ...toSession(row), utterances: rows.map(toUtterance) };
}

/** Marks the session ended. Returns true if it was active. */
export async function endSession(db: Db, id: string): Promise<boolean> {
  const updated = await db
    .update(sessions)
    .set({ status: 'ended', endedAt: new Date() })
    .where(and(eq(sessions.id, id), eq(sessions.status, 'active')))
    .returning({ id: sessions.id });
  return updated.length > 0;
}

export async function listUtterances(db: Db, sessionId: string): Promise<UtteranceRow[]> {
  return db
    .select()
    .from(utterances)
    .where(eq(utterances.sessionId, sessionId))
    .orderBy(asc(utterances.turnIndex), asc(utterances.createdAt));
}

export async function insertUtterance(
  db: Db,
  values: {
    sessionId: string;
    speaker: 'user' | 'ai';
    turnIndex: number;
    text: string;
    startMs?: number | null;
    endMs?: number | null;
    words?: WordTiming[] | null;
    /** Session phase when the utterance was made (practice: warmup, monologue, discussion…). */
    phase?: string | null;
  },
): Promise<UtteranceRow> {
  const [row] = await db
    .insert(utterances)
    .values({
      sessionId: values.sessionId,
      speaker: values.speaker,
      turnIndex: values.turnIndex,
      text: values.text,
      startMs: values.startMs ?? null,
      endMs: values.endMs ?? null,
      words: values.words ?? null,
      phase: values.phase ?? null,
    })
    .returning();
  if (!row) throw new Error('Utterance insert returned no row');
  return row;
}

export async function updateRollingSummary(
  db: Db,
  sessionId: string,
  summary: string,
  throughTurn: number,
): Promise<void> {
  await db
    .update(sessions)
    .set({ rollingSummary: summary, summarizedThroughTurn: throughTurn })
    .where(eq(sessions.id, sessionId));
}

/** Most recent sessions of a mode for a unit (ended only), newest first. */
export async function recentEndedSessions(
  db: Db,
  unitId: string,
  mode: SessionMode,
  limit: number,
): Promise<SessionRow[]> {
  return db
    .select()
    .from(sessions)
    .where(and(eq(sessions.unitId, unitId), eq(sessions.mode, mode), eq(sessions.status, 'ended')))
    .orderBy(desc(sessions.startedAt))
    .limit(limit);
}
