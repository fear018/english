import { z } from 'zod';

/** Role of a sentence in a well-built spoken answer. */
export const STORY_PARTS = [
  'opening',
  'detail',
  'reason',
  'example',
  'feeling',
  'wrap_up',
] as const;
export const storyPartSchema = z.enum(STORY_PARTS);
export type StoryPart = z.infer<typeof storyPartSchema>;

export const modelStorySchema = z.object({
  title: z.string().min(1),
  /** The casual question the story answers (the session topic as a question). */
  question: z.string().min(1),
  /** Who is talking, e.g. "Alex, 29, product designer in San Francisco". */
  speaker: z.string().min(1),
  /** Model monologue, sentence by sentence, each labelled with its role. */
  monologue: z
    .array(z.object({ text: z.string().min(1), part: storyPartSchema }))
    .min(5)
    .max(26),
  /** Model dialogue between two friends on the same topic. */
  dialogue: z
    .array(z.object({ speaker: z.enum(['A', 'B']), text: z.string().min(1) }))
    .min(4)
    .max(18),
  /** How the answer is built, in short tips. */
  tips: z.array(z.string().min(1)).min(1).max(8),
  /** Useful chunks from the texts. */
  chunks: z
    .array(
      z.object({ phrase: z.string().min(1), meaning: z.string().min(1), ru: z.string().min(1) }),
    )
    .min(3)
    .max(16),
});
export type ModelStory = z.infer<typeof modelStorySchema>;

export const modelStoryResponseSchema = z.object({
  status: z.enum(['pending', 'done', 'failed']),
  story: modelStorySchema.nullable(),
});
export type ModelStoryResponse = z.infer<typeof modelStoryResponseSchema>;

/**
 * Lenient version for parsing model output: accepts "Wrap-up", "wrap up" etc. Only for LLM input;
 * API responses use the strict schema (transforms cannot be encoded by the response serializer).
 */
export const storyPartInputSchema = z.preprocess(
  (value) =>
    typeof value === 'string'
      ? value
          .trim()
          .toLowerCase()
          .replace(/[-\s]+/g, '_')
      : value,
  storyPartSchema,
);

export const modelStoryLlmSchema = modelStorySchema.extend({
  monologue: z
    .array(z.object({ text: z.string().min(1), part: storyPartInputSchema }))
    .min(5)
    .max(26),
});
