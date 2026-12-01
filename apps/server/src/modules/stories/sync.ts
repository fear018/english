import type { StoryFile, StoryTranslation } from '@engt/shared';
import { and, isNull, notInArray } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { stories } from '../../db/schema/index.js';

/**
 * Upserts stories from validated files; stories missing from the files are soft-deleted.
 * `translations` holds the current reader translation per story id (others are stored as null).
 */
export async function syncStories(
  db: Db,
  files: StoryFile[],
  translations: Map<string, StoryTranslation> = new Map(),
): Promise<{ stories: number; softDeleted: number }> {
  return db.transaction(async (tx) => {
    const now = new Date();
    for (const file of files) {
      const values = {
        order: file.order,
        title: file.title,
        level: file.level,
        unitId: file.unit_id,
        summary: file.summary,
        paragraphs: file.paragraphs,
        glossary: file.glossary,
        retellPoints: file.retell_points,
        questions: file.questions,
        translation: translations.get(file.id) ?? null,
        deletedAt: null,
        updatedAt: now,
      };
      await tx
        .insert(stories)
        .values({ id: file.id, ...values })
        .onConflictDoUpdate({ target: stories.id, set: values });
    }
    const ids = files.map((f) => f.id);
    const deleted = await tx
      .update(stories)
      .set({ deletedAt: now })
      .where(
        ids.length > 0
          ? and(isNull(stories.deletedAt), notInArray(stories.id, ids))
          : isNull(stories.deletedAt),
      )
      .returning({ id: stories.id });
    return { stories: files.length, softDeleted: deleted.length };
  });
}
