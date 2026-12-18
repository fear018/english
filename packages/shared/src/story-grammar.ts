import { z } from 'zod';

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
