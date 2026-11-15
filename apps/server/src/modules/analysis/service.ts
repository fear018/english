import type { Level } from '@engt/shared';
import { eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { sessionAnalyses } from '../../db/schema/index.js';
import {
  sessionAnalysisPrompt,
  type SessionAnalysisOutput,
} from '../../prompts/session-analysis.js';
import { normalize } from '../../lib/text.js';
import { runJsonPrompt } from '../../prompts/types.js';
import type { LlmClient } from '../../providers/llm/index.js';
import { listUtterances, type SessionRow } from '../sessions/repository.js';

export type AnalysisRow = typeof sessionAnalyses.$inferSelect;

export async function getAnalysis(db: Db, sessionId: string): Promise<AnalysisRow | null> {
  const [row] = await db
    .select()
    .from(sessionAnalyses)
    .where(eq(sessionAnalyses.sessionId, sessionId));
  return row ?? null;
}

export interface AnalysisContext {
  level: Level;
  unitTitle: string;
  grammarNames: string[];
  model: string;
}

/**
 * Runs the post-session analysis with LLM_MODEL_MAIN (T-36) and stores it.
 * Status: pending → done | failed; one retry on failure.
 */
export async function runSessionAnalysis(
  db: Db,
  llm: LlmClient,
  session: SessionRow,
  context: AnalysisContext,
): Promise<SessionAnalysisOutput | null> {
  await db
    .insert(sessionAnalyses)
    .values({ sessionId: session.id, status: 'pending', model: context.model })
    .onConflictDoUpdate({
      target: sessionAnalyses.sessionId,
      set: { status: 'pending', attempts: 0, errorMessage: null, updatedAt: new Date() },
    });

  const utterances = await listUtterances(db, session.id);
  if (!utterances.some((u) => u.speaker === 'user')) {
    const empty = { errors: [], rewrites: [], newVocab: [] };
    await db
      .update(sessionAnalyses)
      .set({ status: 'done', ...empty, cleanedTranscript: null, updatedAt: new Date() })
      .where(eq(sessionAnalyses.sessionId, session.id));
    return empty;
  }

  const includeCleanedTranscript = session.mode === 'vlog_record';
  let lastError = 'unknown error';
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const output = await runJsonPrompt(
        llm,
        sessionAnalysisPrompt,
        {
          level: context.level,
          mode: session.mode,
          unitTitle: context.unitTitle,
          grammarNames: context.grammarNames,
          turns: utterances.map((u) => ({ speaker: u.speaker, text: u.text })),
          includeCleanedTranscript,
        },
        { sessionId: session.id },
      );
      // Drop "corrections" that do not change anything.
      const errors = output.errors.filter((e) => normalize(e.original) !== normalize(e.corrected));
      output.errors = errors;
      await db
        .update(sessionAnalyses)
        .set({
          status: 'done',
          errors,
          rewrites: output.rewrites,
          newVocab: output.newVocab,
          cleanedTranscript: includeCleanedTranscript ? (output.cleanedTranscript ?? null) : null,
          attempts: attempt,
          errorMessage: null,
          updatedAt: new Date(),
        })
        .where(eq(sessionAnalyses.sessionId, session.id));
      return output;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      await db
        .update(sessionAnalyses)
        .set({ attempts: attempt, errorMessage: lastError, updatedAt: new Date() })
        .where(eq(sessionAnalyses.sessionId, session.id));
    }
  }
  await db
    .update(sessionAnalyses)
    .set({ status: 'failed', errorMessage: lastError, updatedAt: new Date() })
    .where(eq(sessionAnalyses.sessionId, session.id));
  return null;
}
