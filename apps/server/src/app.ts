import Fastify from 'fastify';
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import type { AppConfig } from './config/index.js';
import { registerErrorHandling } from './http/error-handler.js';
import { healthRoutes } from './modules/health/routes.js';

export interface AppDeps {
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
  registerErrorHandling(app);

  await app.register(healthRoutes, { checkDb: deps.checkDb });

  return app;
}

export type App = Awaited<ReturnType<typeof buildApp>>;
