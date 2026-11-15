import type { Level } from '@engt/shared';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { grammarItemUsages, grammarProfileItems } from '../../db/schema/index.js';
import { grammarProfilePrompt } from '../../prompts/grammar-profile.js';
import { runJsonPrompt } from '../../prompts/types.js';
import type { LlmClient } from '../../providers/llm/index.js';
import { listUtterances } from '../sessions/repository.js';
import type { CefrLevel } from '../wordlist/wordlist.js';

/** Inventory levels checked for a learner: one level below to one level above. */
export const DETECTION_LEVELS: Record<Level, CefrLevel[]> = {
  B1: ['A2', 'B1', 'B2'],
  B2: ['B1', 'B2', 'C1'],
};

/**
 * Detects which grammar profile items the learner used in a session (main model) and stores them.
 * Returns the number of stored usages. Does nothing when no profile was imported.
 */
export async function detectGrammarProfile(
  db: Db,
  llm: LlmClient,
  sessionId: string,
  level: Level,
): Promise<number> {
  const items = await db
    .select({
      code: grammarProfileItems.code,
      name: grammarProfileItems.name,
      level: grammarProfileItems.level,
    })
    .from(grammarProfileItems)
    .where(
      and(
        inArray(grammarProfileItems.level, DETECTION_LEVELS[level]),
        eq(grammarProfileItems.register, 'spoken'),
      ),
    )
    .orderBy(asc(grammarProfileItems.sort));
  if (items.length === 0) return 0;
  const learnerLines = (await listUtterances(db, sessionId))
    .filter((u) => u.speaker === 'user')
    .map((u) => u.text);
  if (learnerLines.length === 0) return 0;

  const result = await runJsonPrompt(
    llm,
    grammarProfilePrompt,
    { items, learnerLines },
    { sessionId },
  );
  const valid = new Set(items.map((i) => i.code));
  const seen = new Set<string>();
  const rows = result.usages.flatMap((u) => {
    const key = `${u.code}|${String(u.correct)}`;
    if (!valid.has(u.code) || seen.has(key)) return [];
    seen.add(key);
    return [{ sessionId, itemCode: u.code, correct: u.correct, excerpt: u.excerpt.slice(0, 200) }];
  });
  await db.delete(grammarItemUsages).where(eq(grammarItemUsages.sessionId, sessionId));
  if (rows.length > 0) await db.insert(grammarItemUsages).values(rows);
  return rows.length;
}
