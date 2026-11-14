import Fastify from 'fastify';
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import type { AppConfig } from './config/index.js';
import type { Db } from './db/client.js';
import { registerErrorHandling } from './http/error-handler.js';
import { healthRoutes } from './modules/health/routes.js';
import { settingsRoutes } from './modules/settings/routes.js';
import { unitsRoutes } from './modules/units/routes.js';
import type { LlmClient } from './providers/llm/index.js';

export interface AppDeps {
  db: Db;
  /** Database connectivity probe for the health endpoint. Must not throw. */
  checkDb: () => Promise<boolean>;
  llm: LlmClient;
}

/** Builds the Fastify app without starting it, so tests can use `app.inject`. */
export async function buildApp(config: AppConfig, deps: AppDeps) {
  const app = Fastify({
    logger: { level: config.server.logLevel },
    bodyLimit: 5 * 1024 * 1024,
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandling(app);

  await app.register(healthRoutes, { checkDb: deps.checkDb });
  await app.register(settingsRoutes, { db: deps.db, config });
  await app.register(unitsRoutes, { db: deps.db, config });

  return app;
}

export type App = Awaited<ReturnType<typeof buildApp>>;
