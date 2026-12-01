import type { UnitFile } from '@engt/shared';
import { and, isNull, notInArray } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { units } from '../../db/schema/index.js';

export interface SyncResult {
  units: number;
  softDeletedUnits: number;
}

/** Upserts topic units from validated files; units missing from the files are soft-deleted. */
export async function syncCurriculum(db: Db, files: UnitFile[]): Promise<SyncResult> {
  return db.transaction(async (tx) => {
    const now = new Date();
    for (const file of files) {
      const values = {
        order: file.order,
        title: file.title,
        level: file.level,
        deletedAt: null,
        updatedAt: now,
      };
      await tx
        .insert(units)
        .values({ id: file.id, ...values })
        .onConflictDoUpdate({ target: units.id, set: values });
    }
    const ids = files.map((f) => f.id);
    const deleted = await tx
      .update(units)
      .set({ deletedAt: now })
      .where(
        ids.length > 0
          ? and(isNull(units.deletedAt), notInArray(units.id, ids))
          : isNull(units.deletedAt),
      )
      .returning({ id: units.id });
    return { units: files.length, softDeletedUnits: deleted.length };
  });
}
