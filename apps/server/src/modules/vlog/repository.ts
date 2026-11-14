import type { VlogOutline } from '@engt/shared';
import { eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { vlogOutlines } from '../../db/schema/index.js';

export async function getOutline(db: Db, prepSessionId: string): Promise<VlogOutline | null> {
  const [row] = await db
    .select()
    .from(vlogOutlines)
    .where(eq(vlogOutlines.sessionId, prepSessionId));
  return row ? { opening: row.opening, points: row.points, closing: row.closing } : null;
}

export async function saveOutline(
  db: Db,
  prepSessionId: string,
  outline: VlogOutline,
): Promise<VlogOutline> {
  const values = {
    opening: outline.opening,
    points: outline.points,
    closing: outline.closing,
    updatedAt: new Date(),
  };
  await db
    .insert(vlogOutlines)
    .values({ sessionId: prepSessionId, ...values })
    .onConflictDoUpdate({ target: vlogOutlines.sessionId, set: values });
  return outline;
}
