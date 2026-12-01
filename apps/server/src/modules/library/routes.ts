import {
  grammarDetailSchema,
  grammarListResponseSchema,
  wordDetailSchema,
  wordListResponseSchema,
  type CefrLevelValue,
  type StoryLevel,
} from '@engt/shared';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { Db } from '../../db/client.js';
import {
  grammarProfileItems,
  stories,
  storyGrammar,
  storyWords,
  vocabLevels,
} from '../../db/schema/index.js';
import { AppError } from '../../lib/errors.js';
import { cefrIndex } from '../wordlist/wordlist.js';

/** Stories in reading-path order: level first, then their order. */
const STORY_LEVEL_RANK = sql`case ${stories.level} when 'A2' then 0 when 'B1' then 1 when 'B2' then 2 else 3 end`;

/** Words (Oxford 5000) and Grammar (CEFR-J profile), each with the stories they occur in. */
export const libraryRoutes: FastifyPluginAsyncZod<{ db: Db }> = (app, { db }) => {
  app.get('/api/words', { schema: { response: { 200: wordListResponseSchema } } }, async () => {
    const entries = await db
      .select({ word: vocabLevels.word, pos: vocabLevels.pos, level: vocabLevels.level })
      .from(vocabLevels)
      .where(eq(vocabLevels.source, 'oxford'));
    const occurrences = await db
      .select({ word: storyWords.word, ru: storyWords.ru })
      .from(storyWords)
      .innerJoin(stories, eq(stories.id, storyWords.storyId))
      .where(isNull(stories.deletedAt))
      .orderBy(STORY_LEVEL_RANK, asc(stories.order));

    const byWord = new Map<string, { level: CefrLevelValue; pos: Set<string> }>();
    for (const e of entries) {
      const current = byWord.get(e.word);
      if (!current) byWord.set(e.word, { level: e.level, pos: new Set(e.pos ? [e.pos] : []) });
      else {
        if (cefrIndex(e.level) < cefrIndex(current.level)) current.level = e.level;
        if (e.pos) current.pos.add(e.pos);
      }
    }
    const stats = new Map<string, { count: number; ru: string | null }>();
    for (const o of occurrences) {
      const s = stats.get(o.word);
      if (s) {
        s.count += 1;
        s.ru ??= o.ru;
      } else stats.set(o.word, { count: 1, ru: o.ru });
    }
    const words = [...byWord]
      .map(([word, info]) => ({
        word,
        level: info.level,
        pos: [...info.pos],
        storyCount: stats.get(word)?.count ?? 0,
        ru: stats.get(word)?.ru ?? null,
      }))
      .sort((a, b) => cefrIndex(a.level) - cefrIndex(b.level) || a.word.localeCompare(b.word));
    return { words };
  });

  app.get(
    '/api/words/:word',
    { schema: { params: z.object({ word: z.string() }), response: { 200: wordDetailSchema } } },
    async (request) => {
      const word = request.params.word.toLowerCase();
      const rows = await db
        .select({
          id: stories.id,
          title: stories.title,
          level: stories.level,
          sentence: storyWords.sentence,
          token: storyWords.token,
          ru: storyWords.ru,
        })
        .from(storyWords)
        .innerJoin(stories, eq(stories.id, storyWords.storyId))
        .where(and(eq(storyWords.word, word), isNull(stories.deletedAt)))
        .orderBy(STORY_LEVEL_RANK, asc(stories.order));
      return {
        word,
        stories: rows.map((r) => ({
          id: r.id,
          title: r.title,
          level: r.level as StoryLevel,
          sentence: r.sentence,
          highlight: r.token || null,
          ru: r.ru,
        })),
      };
    },
  );

  app.get(
    '/api/grammar',
    { schema: { response: { 200: grammarListResponseSchema } } },
    async () => {
      const counts = db
        .select({ code: storyGrammar.itemCode, n: sql<number>`count(*)::int`.as('n') })
        .from(storyGrammar)
        .innerJoin(stories, eq(stories.id, storyGrammar.storyId))
        .where(isNull(stories.deletedAt))
        .groupBy(storyGrammar.itemCode)
        .as('counts');
      const rows = await db
        .select({ item: grammarProfileItems, n: counts.n })
        .from(grammarProfileItems)
        .leftJoin(counts, eq(counts.code, grammarProfileItems.code))
        .orderBy(asc(grammarProfileItems.sort));
      return {
        items: rows.map(({ item, n }) => ({
          code: item.code,
          name: item.name,
          category: item.category,
          level: item.level,
          register: item.register === 'formal' ? ('formal' as const) : ('spoken' as const),
          spokenAlternative: item.spokenAlternative,
          storyCount: n ?? 0,
        })),
      };
    },
  );

  app.get(
    '/api/grammar/:code',
    { schema: { params: z.object({ code: z.string() }), response: { 200: grammarDetailSchema } } },
    async (request) => {
      const [item] = await db
        .select({ code: grammarProfileItems.code })
        .from(grammarProfileItems)
        .where(eq(grammarProfileItems.code, request.params.code));
      if (!item) throw AppError.notFound('Grammar item not found');
      const rows = await db
        .select({
          id: stories.id,
          title: stories.title,
          level: stories.level,
          sentence: storyGrammar.sentence,
          match: storyGrammar.match,
        })
        .from(storyGrammar)
        .innerJoin(stories, eq(stories.id, storyGrammar.storyId))
        .where(and(eq(storyGrammar.itemCode, item.code), isNull(stories.deletedAt)))
        .orderBy(STORY_LEVEL_RANK, asc(stories.order));
      return {
        code: item.code,
        stories: rows.map((r) => ({
          id: r.id,
          title: r.title,
          level: r.level as StoryLevel,
          sentence: r.sentence,
          highlight: r.match || null,
          ru: null,
        })),
      };
    },
  );

  return Promise.resolve();
};
