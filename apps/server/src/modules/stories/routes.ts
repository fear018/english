import {
  storyDetailSchema,
  storyListResponseSchema,
  storyReadBodySchema,
  type StoryLevel,
} from '@engt/shared';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { Db } from '../../db/client.js';
import { stories, storyReads, units, vocabLevels } from '../../db/schema/index.js';
import { AppError } from '../../lib/errors.js';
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

/** Reading stories (with the precomputed translation) and the learner's "read" marks. */
export const storyRoutes: FastifyPluginAsyncZod<{ db: Db }> = (app, { db }) => {
  async function summaries(where?: ReturnType<typeof eq>) {
    const rows = await db
      .select({
        story: stories,
        unitTitle: units.title,
        unitOrder: units.order,
        readAt: storyReads.readAt,
      })
      .from(stories)
      .innerJoin(units, eq(units.id, stories.unitId))
      .leftJoin(storyReads, eq(storyReads.storyId, stories.id))
      .where(and(isNull(stories.deletedAt), where))
      .orderBy(asc(stories.order));
    return rows.map(({ story, unitTitle, unitOrder, readAt }) => ({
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
        readAt: readAt?.toISOString() ?? null,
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
        translation: item.row.translation ?? null,
      };
    },
  );

  /** Marks a story as read (or not read); the reading path moves on to the next one. */
  app.put(
    '/api/stories/:id/read',
    { schema: { params: z.object({ id: z.string() }), body: storyReadBodySchema } },
    async (request, reply) => {
      const story = await requireStory(request.params.id);
      if (request.body.read) {
        await db
          .insert(storyReads)
          .values({ storyId: story.id })
          .onConflictDoNothing({ target: storyReads.storyId });
      } else {
        await db.delete(storyReads).where(eq(storyReads.storyId, story.id));
      }
      return reply.status(204).send();
    },
  );

  return Promise.resolve();
};
