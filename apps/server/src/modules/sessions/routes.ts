import {
  AUDIO_SAMPLE_RATE,
  clientMessageSchema,
  createSessionBodySchema,
  modelStoryResponseSchema,
  sessionDetailSchema,
  sessionReportSchema,
  sessionSchema,
  type ServerMessage,
} from '@engt/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppConfig } from '../../config/index.js';
import type { Db } from '../../db/client.js';
import { AppError } from '../../lib/errors.js';
import type { SttProvider } from '../../providers/stt/index.js';
import type { MaterialsService } from '../materials/service.js';
import { buildSessionReport } from '../report/service.js';
import { completionRules } from '../units/routes.js';
import { LiveSession, type ModeController } from './live-session.js';
import { getSession, getSessionDetail, toSession, type SessionRow } from './repository.js';
import type { SessionService } from './service.js';

export type ControllerFactory = (session: SessionRow) => Promise<ModeController>;
export type SessionCreator = (body: z.infer<typeof createSessionBodySchema>) => Promise<SessionRow>;

export interface SessionRoutesOptions {
  db: Db;
  config: AppConfig;
  stt: SttProvider;
  sessions: SessionService;
  createController: ControllerFactory;
  createSession: SessionCreator;
  /** Random card mode: a practice session on a random cue card from the unlocked units. */
  createRandomCardSession: () => Promise<SessionRow>;
  materials: MaterialsService;
}

const idParams = z.object({ id: z.string().uuid() });

export const sessionRoutes: FastifyPluginAsyncZod<SessionRoutesOptions> = (app, options) => {
  const { db, config, stt, sessions } = options;

  app.post(
    '/api/sessions',
    { schema: { body: createSessionBodySchema, response: { 201: sessionSchema } } },
    async (request, reply) => {
      const row = await options.createSession(request.body);
      // The model story is ready by the time the practice page opens.
      if (row.mode === 'practice') void options.materials.ensureModelStory(row);
      return reply.status(201).send(toSession(row));
    },
  );

  app.post(
    '/api/sessions/random-card',
    { schema: { response: { 201: sessionSchema } } },
    async (_request, reply) => {
      const row = await options.createRandomCardSession();
      void options.materials.ensureModelStory(row);
      return reply.status(201).send(toSession(row));
    },
  );

  app.get(
    '/api/sessions/:id',
    { schema: { params: idParams, response: { 200: sessionDetailSchema } } },
    async (request) => {
      const detail = await getSessionDetail(db, request.params.id);
      if (!detail) throw AppError.notFound('Session not found');
      return detail;
    },
  );

  app.get(
    '/api/sessions/:id/model-story',
    { schema: { params: idParams, response: { 200: modelStoryResponseSchema } } },
    async (request) => {
      const row = await getSession(db, request.params.id);
      if (!row) throw AppError.notFound('Session not found');
      return options.materials.getModelStory(row);
    },
  );

  app.get(
    '/api/sessions/:id/report',
    { schema: { params: idParams, response: { 200: sessionReportSchema } } },
    async (request) => {
      const report = await buildSessionReport(db, completionRules(config), request.params.id);
      if (!report) throw AppError.notFound('Session not found');
      return report;
    },
  );

  app.post(
    '/api/sessions/:id/end',
    { schema: { params: idParams, response: { 200: sessionSchema } } },
    async (request) => {
      const row = await getSession(db, request.params.id);
      if (!row) throw AppError.notFound('Session not found');
      await sessions.end(row);
      const updated = await getSession(db, row.id);
      if (!updated) throw AppError.notFound('Session not found');
      return toSession(updated);
    },
  );

  app.get(
    '/ws/sessions/:id',
    { websocket: true, schema: { params: idParams } },
    (socket, request) => {
      const send = (message: ServerMessage) => {
        if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message));
      };
      let live: LiveSession | undefined;
      const pendingMessages: { data: Buffer; isBinary: boolean }[] = [];

      const handle = (data: Buffer, isBinary: boolean) => {
        if (!live) {
          pendingMessages.push({ data, isBinary });
          return;
        }
        if (isBinary) {
          live.handleAudio(data);
          return;
        }
        let json: unknown;
        try {
          json = JSON.parse(data.toString('utf8'));
        } catch {
          send({ type: 'error', code: 'BAD_MESSAGE', message: 'Invalid JSON', fatal: false });
          return;
        }
        const parsed = clientMessageSchema.safeParse(json);
        if (!parsed.success) {
          send({ type: 'error', code: 'BAD_MESSAGE', message: 'Unknown message', fatal: false });
          return;
        }
        live.handleClientMessage(parsed.data);
      };

      socket.on('message', (data, isBinary) => {
        const buffer = Array.isArray(data)
          ? Buffer.concat(data)
          : Buffer.isBuffer(data)
            ? data
            : Buffer.from(data);
        handle(buffer, isBinary);
      });

      socket.on('close', () => {
        if (live) {
          const current = live;
          void current.close().finally(() => sessions.detach(current));
        }
      });

      void (async () => {
        const params = idParams.safeParse(request.params);
        const row = params.success ? await getSession(db, params.data.id) : null;
        if (!row || row.status !== 'active') {
          send({
            type: 'error',
            code: row ? 'SESSION_ENDED' : 'SESSION_NOT_FOUND',
            message: row ? 'This session has already ended.' : 'Session not found.',
            fatal: true,
          });
          socket.close(4404, 'session unavailable');
          return;
        }
        const controller = await options.createController(row);
        live = new LiveSession({
          db,
          stt,
          session: row,
          controller,
          send,
          log: request.log,
          sampleRate: AUDIO_SAMPLE_RATE,
          turnEndSilenceMs: config.thresholds.turnEndSilenceMs,
        });
        await live.init();
        await sessions.attach(live);
        send({
          type: 'ready',
          sessionId: row.id,
          mode: row.mode,
          effectiveMaxL3: row.effectiveMaxL3 ?? config.thresholds.maxL3Hints,
          l3ManualOnly: row.l3ManualOnly,
        });
        for (const message of pendingMessages.splice(0)) handle(message.data, message.isBinary);
      })().catch((error: unknown) => {
        request.log.error({ err: error }, 'WebSocket setup failed');
        send({
          type: 'error',
          code: 'INTERNAL',
          message: 'Could not start the session.',
          fatal: true,
        });
        socket.close(1011, 'setup failed');
      });
    },
  );

  return Promise.resolve();
};
