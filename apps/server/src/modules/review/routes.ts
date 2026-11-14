import {
  addWordsBodySchema,
  addWordsResponseSchema,
  gradeBodySchema,
  reviewDueResponseSchema,
  reviewItemSchema,
  spokenCheckResponseSchema,
  type SpokenCheckResponse,
} from '@engt/shared';
import { eq } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { Db } from '../../db/client.js';
import { reviewItems } from '../../db/schema/index.js';
import { AppError } from '../../lib/errors.js';
import { tokenSetSimilarity } from '../../lib/text.js';
import type { SttProvider } from '../../providers/stt/index.js';
import { getAnalysis } from '../analysis/service.js';
import { addWordCards, gradeItem, listDue, reviewCounts, toReviewItem } from './service.js';

const AUDIO_TYPES = ['audio/webm', 'audio/ogg', 'audio/wav', 'audio/mp4', 'audio/mpeg'];

export const reviewRoutes: FastifyPluginAsyncZod<{ db: Db; stt: SttProvider }> = (
  app,
  { db, stt },
) => {
  // Raw audio bodies for spoken answers (T-42).
  for (const type of AUDIO_TYPES) {
    app.addContentTypeParser(
      type,
      { parseAs: 'buffer', bodyLimit: 5 * 1024 * 1024 },
      (_req, body, done) => done(null, body),
    );
  }

  app.get(
    '/api/review/due',
    { schema: { response: { 200: reviewDueResponseSchema } } },
    async () => {
      const now = new Date();
      const [items, counts] = await Promise.all([listDue(db, now), reviewCounts(db, now)]);
      return { items: items.map(toReviewItem), dueCount: counts.due, totalCount: counts.total };
    },
  );

  app.post(
    '/api/review/:id/grade',
    {
      schema: {
        params: z.object({ id: z.string().uuid() }),
        body: gradeBodySchema,
        response: { 200: reviewItemSchema },
      },
    },
    async (request) => {
      const item = await gradeItem(db, request.params.id, request.body.grade);
      if (!item) throw AppError.notFound('Review item not found');
      return toReviewItem(item);
    },
  );

  app.post(
    '/api/review/words',
    { schema: { body: addWordsBodySchema, response: { 200: addWordsResponseSchema } } },
    async (request) => {
      const analysis = await getAnalysis(db, request.body.sessionId);
      if (!analysis || analysis.status !== 'done') {
        throw AppError.badRequest('The session analysis is not ready yet');
      }
      const wanted = new Set(request.body.words.map((w) => w.toLowerCase()));
      const words = analysis.newVocab.filter((v) => wanted.has(v.word.toLowerCase()));
      if (words.length === 0) throw AppError.badRequest('None of these words are in the analysis');
      return addWordCards(db, request.body.sessionId, words);
    },
  );

  app.post(
    '/api/review/:id/spoken',
    {
      schema: {
        params: z.object({ id: z.string().uuid() }),
        response: { 200: spokenCheckResponseSchema },
      },
    },
    async (request) => {
      const [item] = await db
        .select()
        .from(reviewItems)
        .where(eq(reviewItems.id, request.params.id));
      if (!item) throw AppError.notFound('Review item not found');
      const answer = toReviewItem(item).answer;
      if (!answer) throw AppError.badRequest('Spoken answers are only for correction cards');
      const body = request.body;
      if (!Buffer.isBuffer(body) || body.length === 0) throw AppError.badRequest('Send audio');
      const mime = request.headers['content-type']?.split(';')[0] ?? 'audio/webm';
      const transcript = await stt.transcribe(body, mime);
      const similarity = Math.round(tokenSetSimilarity(transcript, answer) * 100) / 100;
      const verdict: SpokenCheckResponse['verdict'] =
        similarity >= 0.8 ? 'correct' : similarity >= 0.5 ? 'close' : 'wrong';
      return { transcript, similarity, verdict };
    },
  );

  return Promise.resolve();
};
