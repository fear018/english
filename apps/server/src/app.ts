import websocket from '@fastify/websocket';
import Fastify from 'fastify';
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import type { AppConfig } from './config/index.js';
import type { Db } from './db/client.js';
import { registerErrorHandling } from './http/error-handler.js';
import { createPostSessionPipeline } from './modules/analysis/pipeline.js';
import { healthRoutes } from './modules/health/routes.js';
import { MaterialsService } from './modules/materials/service.js';
import { knowledgeRoutes } from './modules/knowledge/routes.js';
import { addCorrectionCards } from './modules/review/service.js';
import { reviewRoutes } from './modules/review/routes.js';
import { createRandomCardSession, createSessionForUnit } from './modules/sessions/create.js';
import { storyRoutes } from './modules/stories/routes.js';
import { libraryRoutes } from './modules/library/routes.js';
import { createModeController } from './modules/sessions/controllers/index.js';
import { sessionRoutes, type ControllerFactory } from './modules/sessions/routes.js';
import { SessionService } from './modules/sessions/service.js';
import { settingsRoutes } from './modules/settings/routes.js';
import { todayRoutes } from './modules/today/routes.js';
import { unitsRoutes } from './modules/units/routes.js';
import { vlogRoutes } from './modules/vlog/routes.js';
import type { LlmClient } from './providers/llm/index.js';
import type { SttProvider } from './providers/stt/index.js';

export interface AppDeps {
  db: Db;
  /** Database connectivity probe for the health endpoint. Must not throw. */
  checkDb: () => Promise<boolean>;
  llm: LlmClient;
  stt: SttProvider;
  /** Absolute directory for vlog recordings. */
  mediaDir: string;
  /** Override mode controllers (tests). */
  createController?: ControllerFactory;
}

declare module 'fastify' {
  interface FastifyInstance {
    sessionService: SessionService;
    materials: MaterialsService;
  }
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
  await app.register(websocket, { options: { maxPayload: 1024 * 1024 } });

  const sessionService = new SessionService(deps.db, app.log);
  app.decorate('sessionService', sessionService);
  sessionService.onSessionEnded(
    createPostSessionPipeline({
      db: deps.db,
      llm: deps.llm,
      config,
      log: app.log,
      afterAnalysis: async (session, analysis) => {
        await addCorrectionCards(deps.db, session.id, analysis);
      },
    }),
  );
  const materials = new MaterialsService({ db: deps.db, llm: deps.llm, config, log: app.log });
  app.decorate('materials', materials);
  app.addHook('onClose', async () => {
    await sessionService.closeAll();
    await materials.drain();
  });

  const createController: ControllerFactory =
    deps.createController ??
    ((session) => createModeController({ db: deps.db, llm: deps.llm, config }, session));

  await app.register(healthRoutes, { checkDb: deps.checkDb });
  await app.register(settingsRoutes, { db: deps.db, config });
  await app.register(unitsRoutes, { db: deps.db, config });
  await app.register(reviewRoutes, { db: deps.db, stt: deps.stt });
  await app.register(todayRoutes, { db: deps.db, config });
  await app.register(knowledgeRoutes, { db: deps.db, config });
  await app.register(storyRoutes, { db: deps.db, config });
  await app.register(libraryRoutes, { db: deps.db });
  await app.register(vlogRoutes, { db: deps.db, llm: deps.llm, config, mediaDir: deps.mediaDir });
  await app.register(sessionRoutes, {
    db: deps.db,
    config,
    stt: deps.stt,
    sessions: sessionService,
    createController,
    createSession: (body) => createSessionForUnit(deps.db, config, body),
    createRandomCardSession: () => createRandomCardSession(deps.db, config),
    materials,
  });

  return app;
}

export type App = Awaited<ReturnType<typeof buildApp>>;
