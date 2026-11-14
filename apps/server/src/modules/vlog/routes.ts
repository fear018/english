import { stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import {
  completeRecordingBodySchema,
  createRecordingBodySchema,
  recordingSchema,
  vlogDetailSchema,
  vlogListResponseSchema,
  vlogOutlineResponseSchema,
  vlogOutlineSchema,
  type VlogSummary,
} from '@engt/shared';
import { and, desc, eq } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppConfig } from '../../config/index.js';
import type { Db } from '../../db/client.js';
import { recordings, sessions, units } from '../../db/schema/index.js';
import { AppError } from '../../lib/errors.js';
import { runJsonPrompt } from '../../prompts/types.js';
import { vlogOutlinePrompt } from '../../prompts/vlog.js';
import type { LlmClient } from '../../providers/llm/index.js';
import { getAnalysis } from '../analysis/service.js';
import { getSession, listUtterances, type SessionRow } from '../sessions/repository.js';
import { getSettings } from '../settings/repository.js';
import { completionRules } from '../units/routes.js';
import { getUnitDetail } from '../units/repository.js';
import {
  appendChunk,
  completeRecording,
  createRecording,
  getRecording,
  latestRecordingForSession,
  openRange,
  parseRange,
  toRecording,
} from './recordings.js';
import { getOutline, saveOutline } from './repository.js';
import { buildSrt } from './srt.js';

export interface VlogRoutesOptions {
  db: Db;
  llm: LlmClient;
  config: AppConfig;
  /** Absolute media directory. */
  mediaDir: string;
}

const prepParams = z.object({ prepSessionId: z.string().uuid() });
const idParams = z.object({ id: z.string().uuid() });
const VIDEO_TYPES = ['video/webm', 'video/mp4', 'application/octet-stream'];

async function requirePrep(db: Db, id: string): Promise<SessionRow> {
  const prep = await getSession(db, id);
  if (!prep || prep.mode !== 'vlog_prep') throw AppError.notFound('Vlog prep session not found');
  return prep;
}

export const vlogRoutes: FastifyPluginAsyncZod<VlogRoutesOptions> = (app, options) => {
  const { db, llm, config, mediaDir } = options;
  const rules = completionRules(config);

  for (const type of VIDEO_TYPES) {
    app.addContentTypeParser(
      type,
      { parseAs: 'buffer', bodyLimit: 50 * 1024 * 1024 },
      (_r, body, done) => done(null, body),
    );
  }

  /* ---------- outline (T-44) ---------- */

  app.get(
    '/api/vlog/:prepSessionId/outline',
    { schema: { params: prepParams, response: { 200: vlogOutlineResponseSchema } } },
    async (request) => {
      await requirePrep(db, request.params.prepSessionId);
      return {
        prepSessionId: request.params.prepSessionId,
        outline: await getOutline(db, request.params.prepSessionId),
      };
    },
  );

  app.post(
    '/api/vlog/:prepSessionId/outline',
    { schema: { params: prepParams, response: { 200: vlogOutlineResponseSchema } } },
    async (request) => {
      const prep = await requirePrep(db, request.params.prepSessionId);
      const turns = await listUtterances(db, prep.id);
      if (!turns.some((t) => t.speaker === 'user')) {
        throw AppError.badRequest('Answer a few prep questions first');
      }
      const unit = await getUnitDetail(db, rules, prep.unitId);
      const settings = await getSettings(db);
      const outline = await runJsonPrompt(
        llm,
        vlogOutlinePrompt,
        {
          level: settings.level,
          vlogTheme: unit?.vlogTheme ?? 'my day',
          grammar: (unit?.grammar ?? []).map((g) => ({ name: g.name, description: g.description })),
          vocab: (unit?.vocab ?? []).map((v) => v.lemma),
          turns: turns.map((t) => ({ speaker: t.speaker, text: t.text })),
        },
        { sessionId: prep.id },
      );
      await saveOutline(db, prep.id, outline);
      return { prepSessionId: prep.id, outline };
    },
  );

  app.put(
    '/api/vlog/:prepSessionId/outline',
    {
      schema: {
        params: prepParams,
        body: vlogOutlineSchema,
        response: { 200: vlogOutlineResponseSchema },
      },
    },
    async (request) => {
      await requirePrep(db, request.params.prepSessionId);
      const outline = await saveOutline(db, request.params.prepSessionId, request.body);
      return { prepSessionId: request.params.prepSessionId, outline };
    },
  );

  /* ---------- recordings (T-45) ---------- */

  app.post(
    '/api/recordings',
    { schema: { body: createRecordingBodySchema, response: { 201: recordingSchema } } },
    async (request, reply) => {
      const session = await getSession(db, request.body.sessionId);
      if (!session || session.mode !== 'vlog_record') {
        throw AppError.badRequest('Recordings belong to a vlog_record session');
      }
      const row = await createRecording(db, mediaDir, session.id, request.body.mime);
      return reply.status(201).send(toRecording(row));
    },
  );

  app.put(
    '/api/recordings/:id/chunks',
    { schema: { params: idParams, response: { 200: z.object({ sizeBytes: z.number() }) } } },
    async (request) => {
      const row = await getRecording(db, request.params.id);
      if (!row) throw AppError.notFound('Recording not found');
      if (row.status === 'complete') throw AppError.conflict('Recording is already complete');
      const body = request.body;
      if (!Buffer.isBuffer(body)) throw AppError.badRequest('Send the chunk as a binary body');
      return { sizeBytes: await appendChunk(db, row, body) };
    },
  );

  app.post(
    '/api/recordings/:id/complete',
    {
      schema: {
        params: idParams,
        body: completeRecordingBodySchema,
        response: { 200: recordingSchema },
      },
    },
    async (request) => {
      const row = await getRecording(db, request.params.id);
      if (!row) throw AppError.notFound('Recording not found');
      return toRecording(await completeRecording(db, row, request.body.durationMs));
    },
  );

  /** Media files with Range support so the browser can seek. */
  app.get(
    '/media/:file',
    { schema: { params: z.object({ file: z.string().regex(/^[\w.-]+$/) }) } },
    async (request, reply) => {
      const file = basename(request.params.file);
      const [row] = await db
        .select()
        .from(recordings)
        .where(eq(recordings.filePath, join(mediaDir, file)));
      if (!row) throw AppError.notFound('File not found');
      const size = (await stat(row.filePath)).size;
      const range = parseRange(request.headers.range, size);
      reply
        .header('accept-ranges', 'bytes')
        .header('content-type', row.mime.split(';')[0] ?? 'video/webm');
      if (request.query && typeof request.query === 'object' && 'download' in request.query) {
        reply.header('content-disposition', `attachment; filename="${file}"`);
      }
      if (range) {
        reply
          .status(206)
          .header('content-range', `bytes ${range.start}-${range.end}/${size}`)
          .header('content-length', range.end - range.start + 1);
      } else {
        reply.header('content-length', size);
      }
      return reply.send(openRange(row.filePath, range));
    },
  );

  /* ---------- library (T-49) and exports (T-48) ---------- */

  async function summary(session: SessionRow, unitTitle: string): Promise<VlogSummary> {
    const recording = await latestRecordingForSession(db, session.id);
    const analysis = await getAnalysis(db, session.id);
    return {
      sessionId: session.id,
      prepSessionId: session.prepSessionId,
      unitId: session.unitId,
      unitTitle,
      startedAt: session.startedAt.toISOString(),
      status: session.status,
      recording: recording ? toRecording(recording) : null,
      analysisStatus: analysis?.status ?? null,
    };
  }

  app.get('/api/vlogs', { schema: { response: { 200: vlogListResponseSchema } } }, async () => {
    const rows = await db
      .select({ session: sessions, unitTitle: units.title })
      .from(sessions)
      .innerJoin(units, eq(units.id, sessions.unitId))
      .where(and(eq(sessions.mode, 'vlog_record')))
      .orderBy(desc(sessions.startedAt));
    return { vlogs: await Promise.all(rows.map((r) => summary(r.session, r.unitTitle))) };
  });

  app.get(
    '/api/vlogs/:id',
    { schema: { params: idParams, response: { 200: vlogDetailSchema } } },
    async (request) => {
      const session = await getSession(db, request.params.id);
      if (!session || session.mode !== 'vlog_record') throw AppError.notFound('Vlog not found');
      const unit = await getUnitDetail(db, rules, session.unitId);
      return {
        ...(await summary(session, unit?.title ?? session.unitId)),
        outline: session.prepSessionId ? await getOutline(db, session.prepSessionId) : null,
      };
    },
  );

  app.get(
    '/api/sessions/:id/export.srt',
    { schema: { params: idParams } },
    async (request, reply) => {
      const utterances = (await listUtterances(db, request.params.id)).filter(
        (u) => u.speaker === 'user',
      );
      const words = utterances.flatMap((u) => u.words ?? []);
      return reply
        .header('content-type', 'application/x-subrip; charset=utf-8')
        .header(
          'content-disposition',
          `attachment; filename="vlog-${request.params.id.slice(0, 8)}.srt"`,
        )
        .send(buildSrt(words));
    },
  );

  app.get(
    '/api/sessions/:id/export.md',
    { schema: { params: idParams } },
    async (request, reply) => {
      const session = await getSession(db, request.params.id);
      if (!session) throw AppError.notFound('Session not found');
      const unit = await getUnitDetail(db, rules, session.unitId);
      const analysis = await getAnalysis(db, session.id);
      const raw = (await listUtterances(db, session.id))
        .filter((u) => u.speaker === 'user')
        .map((u) => u.text)
        .join('\n\n');
      const body = analysis?.cleanedTranscript ?? raw;
      const markdown = `# ${unit?.vlogTheme ?? 'Vlog'}\n\n_${unit?.title ?? ''} · ${session.startedAt.toISOString().slice(0, 10)}_\n\n${body}\n`;
      return reply
        .header('content-type', 'text/markdown; charset=utf-8')
        .header('content-disposition', `attachment; filename="vlog-${session.id.slice(0, 8)}.md"`)
        .send(markdown);
    },
  );

  return Promise.resolve();
};
