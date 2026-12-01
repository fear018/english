import type { StoryFile, StoryGrammarFile, StoryTranslation } from '@engt/shared';
import { eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import {
  grammarProfileItems,
  storyGrammar,
  storyWords,
  vocabLevels,
} from '../../db/schema/index.js';
import { oxfordIndex, storyWordOccurrences } from './words.js';

const CHUNK = 1000;

/**
 * Rebuilds the Words and Grammar indexes of the stories: Oxford words found in each story (with
 * the sentence and its Russian meaning) and the precomputed grammar items. Needs the Oxford list
 * and the grammar profile (pnpm profiles:import); without them the indexes stay empty.
 */
export async function syncStoryLibrary(
  db: Db,
  files: StoryFile[],
  translations: Map<string, StoryTranslation>,
  grammar: Map<string, StoryGrammarFile['items']>,
): Promise<{ words: number; grammar: number }> {
  const oxford = await db
    .selectDistinct({ word: vocabLevels.word })
    .from(vocabLevels)
    .where(eq(vocabLevels.source, 'oxford'));
  const index = oxfordIndex(oxford.map((r) => r.word));
  const codes = new Set(
    (await db.select({ code: grammarProfileItems.code }).from(grammarProfileItems)).map(
      (r) => r.code,
    ),
  );

  const wordRows = files.flatMap((file) =>
    storyWordOccurrences(file.paragraphs, translations.get(file.id) ?? null, index).map((o) => ({
      storyId: file.id,
      ...o,
    })),
  );
  const grammarRows = files.flatMap((file) =>
    (grammar.get(file.id) ?? [])
      .filter((item) => codes.has(item.code))
      .map((item) => ({
        storyId: file.id,
        itemCode: item.code,
        sentence: item.sentence,
        match: item.match,
      })),
  );

  await db.transaction(async (tx) => {
    await tx.delete(storyWords);
    for (let i = 0; i < wordRows.length; i += CHUNK) {
      await tx.insert(storyWords).values(wordRows.slice(i, i + CHUNK));
    }
    await tx.delete(storyGrammar);
    for (let i = 0; i < grammarRows.length; i += CHUNK) {
      await tx.insert(storyGrammar).values(grammarRows.slice(i, i + CHUNK));
    }
  });
  return { words: wordRows.length, grammar: grammarRows.length };
}
