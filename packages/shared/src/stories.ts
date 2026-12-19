import { z } from 'zod';
import { cefrLevelSchema } from './curriculum.js';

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
    paragraphs: z.array(nonEmpty).min(3).max(40),
    glossary: z.array(storyGlossEntrySchema).max(60),
    /** Main points, shown as the card for the retelling. */
    retell_points: z.array(nonEmpty).min(3).max(5),
    /** Discussion questions after the retelling. */
    questions: z.array(nonEmpty).min(2).max(4),
  })
  .strict();
export type StoryFile = z.infer<typeof storyFileSchema>;

/* ---------- Reader translation (precomputed, no AI at reading time) ---------- */

/** One sentence of a story with its translation and in-context word translations. */
export const sentenceTranslationSchema = z.object({
  /** The sentence as produced by `splitSentences`. */
  text: nonEmpty,
  /** Natural Russian translation of the whole sentence. */
  ru: nonEmpty,
  /** `wordKey(word)` → Russian for this word in this sentence. */
  words: z.record(z.string(), nonEmpty),
  /** Multi-word chunks of the sentence (phrasal verbs, idioms) with their meaning. */
  phrases: z.array(z.object({ text: nonEmpty, ru: nonEmpty })).max(12),
});
export type SentenceTranslation = z.infer<typeof sentenceTranslationSchema>;

/** Sentences per paragraph, in story order. */
export const storyTranslationSchema = z.array(z.array(sentenceTranslationSchema));
export type StoryTranslation = z.infer<typeof storyTranslationSchema>;

/** File in `curriculum/story-translations/<story id>.json`. */
export const storyTranslationFileSchema = z
  .object({ id: slug, paragraphs: storyTranslationSchema })
  .strict();
export type StoryTranslationFile = z.infer<typeof storyTranslationFileSchema>;

/**
 * File `curriculum/story-usefulness.json`: story id → how likely the reader is to be in such a
 * situation and talk about it (3 = often: work, money, plans; 1 = rarely). Rated by hand.
 */
export const storyUsefulnessFileSchema = z.record(
  slug,
  z.union([z.literal(1), z.literal(2), z.literal(3)]),
);
export type StoryUsefulnessFile = z.infer<typeof storyUsefulnessFileSchema>;

export const STORY_PRIORITIES = ['high', 'medium', 'low'] as const;
export const storyPrioritySchema = z.enum(STORY_PRIORITIES);
export type StoryPriority = z.infer<typeof storyPrioritySchema>;

/** What a story is about (the topic badge). */
export const STORY_TOPICS = [
  'work',
  'business',
  'money',
  'technology',
  'learning',
  'communication',
  'life',
  'habits',
  'health',
  'family',
  'people',
  'childhood',
  'home',
  'food',
  'things',
  'travel',
  'leisure',
  'art',
  'sports',
  'holidays',
  'nature',
  'media',
  'society',
] as const;
export const storyTopicSchema = z.enum(STORY_TOPICS);
export type StoryTopic = z.infer<typeof storyTopicSchema>;

/** File `curriculum/story-topics.json`: story id → its main topic, chosen by hand. */
export const storyTopicsFileSchema = z.record(slug, storyTopicSchema);
export type StoryTopicsFile = z.infer<typeof storyTopicsFileSchema>;

/* ---------- Breakdown of a monologue (how the story is built) ---------- */

/** What a part does in a story, in the order the parts usually come. */
export const STORY_PART_ROLES = ['hook', 'problem', 'turn', 'takeaway', 'ending'] as const;
export const storyPartRoleSchema = z.enum(STORY_PART_ROLES);
export type StoryPartRole = z.infer<typeof storyPartRoleSchema>;

export const storyBreakdownSchema = z
  .object({
    parts: z
      .array(
        z
          .object({
            role: storyPartRoleSchema,
            /** What happens in this part and why it works, in Russian. */
            what: nonEmpty,
            phrases: z
              .array(
                z
                  .object({
                    /** Words exactly as they are in the story. */
                    text: nonEmpty,
                    ru: nonEmpty,
                    /** The same phrase with gaps, for the reader's own story. */
                    template: nonEmpty,
                  })
                  .strict(),
              )
              .min(1)
              .max(4),
          })
          .strict(),
      )
      .min(3)
      .max(6),
  })
  .strict();
export type StoryBreakdown = z.infer<typeof storyBreakdownSchema>;

/** File `curriculum/story-breakdowns.json`: story id → its breakdown, made by hand. */
export const storyBreakdownsFileSchema = z.record(slug, storyBreakdownSchema);
export type StoryBreakdownsFile = z.infer<typeof storyBreakdownsFileSchema>;

/* ---------- API ---------- */

export const storySummarySchema = z.object({
  id: z.string(),
  order: z.number().int(),
  title: z.string(),
  level: storyLevelSchema,
  unitId: z.string(),
  unitTitle: z.string(),
  /** Order of the story's unit (topic order of the reading path). */
  unitOrder: z.number().int(),
  summary: z.string(),
  /** Main topic; null when `story-topics.json` has none for the story yet. */
  topic: storyTopicSchema.nullable(),
  wordCount: z.number().int(),
  glossaryCount: z.number().int(),
  /** How useful the story is compared with the others of its level. */
  priority: storyPrioritySchema,
  /** Place by usefulness inside the level (1 = read first). */
  priorityRank: z.number().int().min(1),
  /** When the reader marked the story as read in this browser (null: not read yet). */
  readAt: z.string().nullable(),
});
export type StorySummary = z.infer<typeof storySummarySchema>;

export const storyListResponseSchema = z.object({ stories: z.array(storySummarySchema) });
export type StoryListResponse = z.infer<typeof storyListResponseSchema>;

export const storyDetailSchema = storySummarySchema.extend({
  paragraphs: z.array(z.string()),
  glossary: z.array(storyGlossEntrySchema.extend({ level: cefrLevelSchema.nullable() })),
  /** Precomputed reader translation; null until `pnpm stories:translate` ran for this story. */
  translation: storyTranslationSchema.nullable(),
  /** How the story is built, with phrases to reuse; null when there is none for it. */
  breakdown: storyBreakdownSchema.nullable(),
  /** Main points for retelling the story out loud. */
  retellPoints: z.array(z.string()),
  /** Questions to answer out loud after the retelling. */
  questions: z.array(z.string()),
});
export type StoryDetail = z.infer<typeof storyDetailSchema>;
