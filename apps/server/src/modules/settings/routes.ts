import { settingsResponseSchema, settingsSchema, type RuntimeConfig } from '@engt/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { AppConfig } from '../../config/index.js';
import type { Db } from '../../db/client.js';
import { getSettings, updateSettings } from './repository.js';

export interface SettingsRoutesOptions {
  db: Db;
  config: AppConfig;
}

export function runtimeConfig(config: AppConfig): RuntimeConfig {
  const t = config.thresholds;
  return {
    turnEndSilenceMs: t.turnEndSilenceMs,
    vadPrerollMs: t.vadPrerollMs,
    vadTailMs: t.vadTailMs,
    vlogPauseMs: t.vlogPauseMs,
    vlogOverlayMaxWords: t.vlogOverlayMaxWords,
    shortAnswerWords: t.shortAnswerWords,
    answerGoalWords: t.answerGoalWords,
    mockProviders: config.providers.mock,
  };
}

export const settingsRoutes: FastifyPluginAsyncZod<SettingsRoutesOptions> = (
  app,
  { db, config },
) => {
  app.get('/api/settings', { schema: { response: { 200: settingsResponseSchema } } }, async () => ({
    settings: await getSettings(db),
    runtime: runtimeConfig(config),
  }));

  app.put(
    '/api/settings',
    { schema: { body: settingsSchema, response: { 200: settingsResponseSchema } } },
    async (request) => ({
      settings: await updateSettings(db, request.body),
      runtime: runtimeConfig(config),
    }),
  );

  return Promise.resolve();
};
