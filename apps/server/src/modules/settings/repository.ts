import type { Settings } from '@engt/shared';
import { eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { settings } from '../../db/schema/index.js';

const SETTINGS_ID = 1;

function toSettings(row: typeof settings.$inferSelect): Settings {
  return {
    level: row.level,
    cohostStyle: row.cohostStyle,
    hintSilenceMs: row.hintSilenceMs,
    maxL3Hints: row.maxL3Hints,
    practiceDays: row.practiceDays,
    vlogDay: row.vlogDay,
    correctionMode: row.correctionMode,
  };
}

/** Returns the single settings row, creating it with defaults if missing. */
export async function getSettings(db: Db): Promise<Settings> {
  await db.insert(settings).values({ id: SETTINGS_ID }).onConflictDoNothing();
  const [row] = await db.select().from(settings).where(eq(settings.id, SETTINGS_ID));
  if (!row) {
    throw new Error('Settings row missing after upsert');
  }
  return toSettings(row);
}

export async function updateSettings(db: Db, next: Settings): Promise<Settings> {
  const values = {
    level: next.level,
    cohostStyle: next.cohostStyle,
    hintSilenceMs: next.hintSilenceMs,
    maxL3Hints: next.maxL3Hints,
    practiceDays: [...next.practiceDays].sort((a, b) => a - b),
    vlogDay: next.vlogDay,
    correctionMode: next.correctionMode,
    updatedAt: new Date(),
  };
  const [row] = await db
    .insert(settings)
    .values({ id: SETTINGS_ID, ...values })
    .onConflictDoUpdate({ target: settings.id, set: values })
    .returning();
  if (!row) {
    throw new Error('Settings upsert returned no row');
  }
  return toSettings(row);
}
