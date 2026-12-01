import {
  sessionSchema,
  storyDetailSchema,
  storyListResponseSchema,
  type StoryLevel,
} from '@engt/shared';
import { and, asc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppConfig } from '../../config/index.js';
import type { Db } from '../../db/client.js';
import { sessions, stories, units, vocabLevels } from '../../db/schema/index.js';
import { AppError } from '../../lib/errors.js';
import { createSessionForUnit } from '../sessions/create.js';
import { toSession } from '../sessions/repository.js';
import { cefrIndex, type CefrLevel } from '../wordlist/wordlist.js';
import { storyWordCount } from './coverage.js';

type StoryRow = typeof stories.$inferSelect;

/** Lowest CEFR level of single words (multi-word phrases have none). */
async function levelsOf(db: Db, words: string[]): Promise<Map<string, CefrLevel>> {
  const single = [...new Set(words.map((w) => w.toLowerCase()).filter((w) => !/\s/.test(w)))];
  const result = new Map<string, CefrLevel>();
  if (single.length === 0) return result;
  const rows = await db
    .select({ word: vocabLevels.word, level: vocabLevels.level })
    .from(vocabLevels)
    .where(inArray(vocabLevels.word, single));
  for (const row of rows) {
    const current = result.get(row.word);
    if (!current || cefrIndex(row.level) < cefrIndex(current)) result.set(row.word, row.level);
  }
  return result;
}

/** Reading stories and retelling (speaking) sessions. */
export const storyRoutes: FastifyPluginAsyncZod<{ db: Db; config: AppConfig }> = (
  app,
  { db, config },
) => {
  async function summaries(where?: ReturnType<typeof eq>) {
    const rows = await db
      .select({ story: stories, unitTitle: units.title, unitOrder: units.order })
      .from(stories)
      .innerJoin(units, eq(units.id, stories.unitId))
      .where(and(isNull(stories.deletedAt), where))
      .orderBy(asc(stories.order));
    const retells = await db
      .select({ storyId: sessions.storyId, n: sql<number>`count(*)::int` })
      .from(sessions)
      .where(and(isNotNull(sessions.storyId), eq(sessions.status, 'ended')))
      .groupBy(sessions.storyId);
    const retellCount = new Map(retells.map((r) => [r.storyId, r.n]));
    return rows.map(({ story, unitTitle, unitOrder }) => ({
      row: story,
      summary: {
        id: story.id,
        order: story.order,
        title: story.title,
        level: story.level as StoryLevel,
        unitId: story.unitId,
        unitTitle,
        unitOrder,
        summary: story.summary,
        wordCount: storyWordCount(story.paragraphs),
        glossaryCount: story.glossary.length,
        retells: retellCount.get(story.id) ?? 0,
      },
    }));
  }

  async function requireStory(id: string): Promise<StoryRow> {
    const [row] = await db
      .select()
      .from(stories)
      .where(and(eq(stories.id, id), isNull(stories.deletedAt)));
    if (!row) throw AppError.notFound('Story not found');
    return row;
  }

  app.get('/api/stories', { schema: { response: { 200: storyListResponseSchema } } }, async () => ({
    stories: (await summaries()).map((s) => s.summary),
  }));

  app.get(
    '/api/stories/:id',
    { schema: { params: z.object({ id: z.string() }), response: { 200: storyDetailSchema } } },
    async (request) => {
      const [item] = await summaries(eq(stories.id, request.params.id));
      if (!item) throw AppError.notFound('Story not found');
      const levels = await levelsOf(
        db,
        item.row.glossary.map((g) => g.lemma),
      );
      return {
        ...item.summary,
        paragraphs: item.row.paragraphs,
        glossary: item.row.glossary.map((g) => ({
          ...g,
          level: levels.get(g.lemma.toLowerCase()) ?? null,
        })),
        retellPoints: item.row.retellPoints,
        questions: item.row.questions,
        translation: item.row.translation ?? null,
      };
    },
  );

  /** Starts a retelling session: Part 2 style talk on the story, then a short discussion. */
  app.post(
    '/api/stories/:id/retell',
    { schema: { params: z.object({ id: z.string() }), response: { 201: sessionSchema } } },
    async (request, reply) => {
      const story = await requireStory(request.params.id);
      const row = await createSessionForUnit(
        db,
        config,
        { mode: 'practice', unitId: story.unitId },
        { topic: story.title, storyId: story.id, allowLocked: true },
      );
      return reply.status(201).send(toSession(row));
    },
  );

  return Promise.resolve();
};
