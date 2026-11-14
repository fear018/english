import { unitDetailSchema, unitListResponseSchema } from '@engt/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppConfig } from '../../config/index.js';
import type { Db } from '../../db/client.js';
import { AppError } from '../../lib/errors.js';
import type { CompletionRules } from './completion.js';
import { getUnitDetail, listUnitsWithTargets } from './repository.js';

export function completionRules(config: AppConfig): CompletionRules {
  return {
    grammarCorrectMin: config.thresholds.unitGrammarCorrectMin,
    vocabCoverageMin: config.thresholds.unitVocabCoverageMin,
    practiceSessionsMin: config.thresholds.unitPracticeSessionsMin,
  };
}

export const unitsRoutes: FastifyPluginAsyncZod<{ db: Db; config: AppConfig }> = (
  app,
  { db, config },
) => {
  const rules = completionRules(config);

  app.get('/api/units', { schema: { response: { 200: unitListResponseSchema } } }, async () => {
    const units = await listUnitsWithTargets(db, rules);
    return { units: units.map((u) => u.summary) };
  });

  app.get(
    '/api/units/:id',
    {
      schema: {
        params: z.object({ id: z.string().min(1) }),
        response: { 200: unitDetailSchema },
      },
    },
    async (request) => {
      const unit = await getUnitDetail(db, rules, request.params.id);
      if (!unit) throw AppError.notFound(`Unit ${request.params.id} not found`);
      return unit;
    },
  );

  return Promise.resolve();
};
