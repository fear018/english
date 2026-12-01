import { resolve } from 'node:path';
import fastifyStatic from '@fastify/static';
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
import { libraryRoutes } from './modules/library/routes.js';
import { storyRoutes } from './modules/stories/routes.js';

export interface AppDeps {
  db: Db;
  /** Database connectivity probe for the health endpoint. Must not throw. */
  checkDb: () => Promise<boolean>;
}

/** Builds the Fastify app without starting it, so tests can use `app.inject`. */
export async function buildApp(config: AppConfig, deps: AppDeps) {
  const app = Fastify({
    logger: { level: config.server.logLevel },
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandling(app, { spaFallback: Boolean(config.webDir) });
  if (config.webDir) {
    // Docker / production: the API server also serves the built web app.
    await app.register(fastifyStatic, { root: resolve(config.webDir), wildcard: false });
  }

  await app.register(healthRoutes, { checkDb: deps.checkDb });
  await app.register(storyRoutes, { db: deps.db });
  await app.register(libraryRoutes, { db: deps.db });

  return app;
}

export type App = Awaited<ReturnType<typeof buildApp>>;
