import type { FastifyBaseLogger } from 'fastify';
import type { AppConfig } from '../../config/index.js';
import type { Db } from '../../db/client.js';
import type { LlmClient } from '../../providers/llm/index.js';
import { computeAndStoreMetrics } from '../metrics/service.js';
import { updateLearnerProfile, updateUnitProgress } from '../progress/service.js';
import type { SessionRow } from '../sessions/repository.js';
import { getSettings } from '../settings/repository.js';
import { completionRules } from '../units/routes.js';
import { getUnitDetail } from '../units/repository.js';
import { detectGrammarProfile } from '../profiles/detection.js';
import { criteriaBand, runSessionAnalysis } from './service.js';
import type { SessionAnalysisOutput } from '../../prompts/session-analysis.js';

export interface PostSessionDeps {
  db: Db;
  llm: LlmClient;
  config: AppConfig;
  log: FastifyBaseLogger;
  /** Extra steps after the analysis (e.g. review cards, T-41). */
  afterAnalysis?: (session: SessionRow, analysis: SessionAnalysisOutput) => Promise<void>;
}

/**
 * Runs after a session ends: analysis (T-36) → metrics (T-37) → unit progress and learner
 * profile (T-38). Vlog prep sessions only collect material and are not analysed.
 */
export function createPostSessionPipeline(deps: PostSessionDeps) {
  return async (session: SessionRow): Promise<void> => {
    const { db, llm, config, log } = deps;
    const rules = completionRules(config);

    if (session.mode !== 'vlog_prep') {
      const unit = await getUnitDetail(db, rules, session.unitId);
      const settings = await getSettings(db);
      const analysis = await runSessionAnalysis(db, llm, session, {
        level: settings.level,
        unitTitle: unit?.title ?? session.unitId,
        grammarNames: unit?.grammar.map((g) => g.name) ?? [],
        model: config.providers.llmModelMain,
      });
      if (!analysis) log.warn({ sessionId: session.id }, 'Session analysis failed');
      await computeAndStoreMetrics(
        db,
        session.id,
        analysis?.errors.length ?? 0,
        criteriaBand(analysis?.criteria),
      );
      if (analysis && deps.afterAnalysis) await deps.afterAnalysis(session, analysis);
      if (analysis) await updateLearnerProfile(db);
      try {
        await detectGrammarProfile(db, llm, session.id, settings.level);
      } catch (error) {
        log.warn({ err: error, sessionId: session.id }, 'Grammar profile detection failed');
      }
    }

    if (session.mode === 'practice') {
      const progress = await updateUnitProgress(db, rules, session.unitId);
      if (progress.completed) {
        log.info({ unitId: session.unitId, unlocked: progress.unlockedUnitId }, 'Unit completed');
      }
    }
  };
}
