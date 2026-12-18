import { z } from 'zod';
import { cefrLevelSchema } from './curriculum.js';
import { storyLevelSchema } from './stories.js';

/* ---------- Words: the Oxford 5000 and the stories they occur in ---------- */

export const wordListItemSchema = z.object({
  word: z.string(),
  /** Lowest Oxford level of the headword. */
  level: cefrLevelSchema,
  /** Parts of speech listed by Oxford ("noun", "verb"…). */
  pos: z.array(z.string()),
  /** Stories the word occurs in (any form). */
  storyCount: z.number().int(),
  /** Russian meaning in its first story, from the precomputed reader translation. */
  ru: z.string().nullable(),
});
export type WordListItem = z.infer<typeof wordListItemSchema>;

export const wordListResponseSchema = z.object({ words: z.array(wordListItemSchema) });
export type WordListResponse = z.infer<typeof wordListResponseSchema>;

/** A story where a word occurs, with the example sentence. */
export const libraryStoryRefSchema = z.object({
  id: z.string(),
  title: z.string(),
  level: storyLevelSchema,
  sentence: z.string(),
  /** Part of the sentence to highlight (the word form). */
  highlight: z.string().nullable(),
  /** Russian for the word in that sentence. */
  ru: z.string().nullable(),
});
export type LibraryStoryRef = z.infer<typeof libraryStoryRefSchema>;

export const wordDetailSchema = z.object({
  word: z.string(),
  stories: z.array(libraryStoryRefSchema),
});
export type WordDetail = z.infer<typeof wordDetailSchema>;

/* ---------- Grammar items of the CEFR-J profile found in each story ---------- */

/** File in `curriculum/story-grammar/<story id>.json` (precomputed once by the main model). */
export const storyGrammarFileSchema = z
  .object({
    id: z.string().min(1),
    /** Hash of the story text it was made for (`storyTextHash`); stale when the text changes. */
    text_hash: z.string().min(1),
    items: z.array(
      z.object({
        code: z.string().min(1),
        sentence: z.string().min(1),
        /** Words of the sentence that form the structure. */
        match: z.string().min(1),
      }),
    ),
  })
  .strict();
export type StoryGrammarFile = z.infer<typeof storyGrammarFileSchema>;
