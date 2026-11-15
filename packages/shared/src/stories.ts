import { z } from 'zod';
import { cefrLevelSchema } from './knowledge.js';

const slug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, digits and dashes (kebab-case)');
const nonEmpty = z.string().trim().min(1);

export const STORY_LEVELS = ['A2', 'B1', 'B2', 'C1'] as const;
export const storyLevelSchema = z.enum(STORY_LEVELS);
export type StoryLevel = z.infer<typeof storyLevelSchema>;

/** A target word of a story with its meaning in that story. */
export const storyGlossEntrySchema = z.object({
  /** The word or phrase exactly as it appears in the text (first occurrence). */
  text: nonEmpty,
  /** Dictionary form, lowercase ("figure out"). */
  lemma: nonEmpty,
  /** Short meaning in simple English, in this context. */
  meaning: nonEmpty,
  /** Natural Russian translation in this context. */
  ru: nonEmpty,
});
export type StoryGlossEntry = z.infer<typeof storyGlossEntrySchema>;

/** One reading story in `curriculum/stories/*.json`. */
export const storyFileSchema = z
  .object({
    id: slug,
    order: z.number().int().min(1),
    title: nonEmpty,
    level: storyLevelSchema,
    /** Unit whose topic the story is about (retelling sessions belong to this unit). */
    unit_id: slug,
    summary: nonEmpty,
    paragraphs: z.array(nonEmpty).min(3).max(20),
    glossary: z.array(storyGlossEntrySchema).max(60),
    /** Main points, shown as the card for the retelling. */
    retell_points: z.array(nonEmpty).min(3).max(5),
    /** Discussion questions after the retelling. */
    questions: z.array(nonEmpty).min(2).max(4),
  })
  .strict();
export type StoryFile = z.infer<typeof storyFileSchema>;

/* ---------- API ---------- */

export const storySummarySchema = z.object({
  id: z.string(),
  order: z.number().int(),
  title: z.string(),
  level: storyLevelSchema,
  unitId: z.string(),
  unitTitle: z.string(),
  summary: z.string(),
  wordCount: z.number().int(),
  glossaryCount: z.number().int(),
  /** Ended retelling sessions of this story. */
  retells: z.number().int(),
});
export type StorySummary = z.infer<typeof storySummarySchema>;

export const storyListResponseSchema = z.object({ stories: z.array(storySummarySchema) });

export const storyDetailSchema = storySummarySchema.extend({
  paragraphs: z.array(z.string()),
  glossary: z.array(storyGlossEntrySchema.extend({ level: cefrLevelSchema.nullable() })),
  retellPoints: z.array(z.string()),
  questions: z.array(z.string()),
});
export type StoryDetail = z.infer<typeof storyDetailSchema>;

/** Translate a word or short phrase in context (reader popover). */
export const translateBodySchema = z.object({
  text: z.string().trim().min(1).max(80),
  /** The sentence it appears in. */
  context: z.string().trim().min(1).max(600),
});
export type TranslateBody = z.infer<typeof translateBodySchema>;

export const translateResponseSchema = z.object({
  text: z.string(),
  lemma: z.string(),
  meaning: z.string(),
  ru: z.string(),
  level: cefrLevelSchema.nullable(),
});
export type TranslateResponse = z.infer<typeof translateResponseSchema>;

/** Add a word from a story to review. */
export const addStoryWordBodySchema = z.object({
  storyId: z.string().min(1),
  lemma: z.string().trim().min(1).max(80),
  meaning: z.string().trim().min(1).max(300),
  ru: z.string().trim().min(1).max(200),
  example: z.string().trim().min(1).max(600),
});
export type AddStoryWordBody = z.infer<typeof addStoryWordBodySchema>;
