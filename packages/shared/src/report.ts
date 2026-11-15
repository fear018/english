import { z } from 'zod';
import { unitStatusSchema } from './curriculum.js';
import { sessionSchema, utteranceSchema } from './ws.js';

export const sessionMetricsSchema = z.object({
  speakingMs: z.number(),
  words: z.number(),
  wpm: z.number(),
  uniqueLemmas: z.number(),
  errorsPer100: z.number(),
  l3Share: z.number(),
  targetAccuracy: z.number().nullable(),
  /** Average words per learner answer. */
  avgAnswerWords: z.number(),
  longestAnswerWords: z.number().int(),
  /** Part 2 talk (practice). */
  monologueWords: z.number().int(),
  monologueMs: z.number().int(),
  /** Overall IELTS-style estimate (practice), null when not rated. */
  estimatedBand: z.number().nullable(),
});
export type SessionMetrics = z.infer<typeof sessionMetricsSchema>;

const criterionScoreSchema = z.object({ band: z.number(), comment: z.string() });

export const speakingCriteriaSchema = z.object({
  fluency: criterionScoreSchema,
  lexical: criterionScoreSchema,
  grammar: criterionScoreSchema,
  tips: z.array(z.string()),
});
export type SpeakingCriteria = z.infer<typeof speakingCriteriaSchema>;

export const analysisSchema = z.object({
  status: z.enum(['pending', 'done', 'failed']),
  errors: z.array(
    z.object({
      original: z.string(),
      corrected: z.string(),
      explanation: z.string(),
      category: z.string(),
    }),
  ),
  rewrites: z.array(z.object({ original: z.string(), natural: z.string() })),
  newVocab: z.array(z.object({ word: z.string(), meaning: z.string(), example: z.string() })),
  cleanedTranscript: z.string().nullable(),
  /** IELTS-style speaking estimate (practice sessions). */
  criteria: speakingCriteriaSchema.nullable(),
});
export type Analysis = z.infer<typeof analysisSchema>;

const hintCountsSchema = z.object({
  used: z.number().int(),
  partial: z.number().int(),
  ignored: z.number().int(),
  active: z.number().int(),
});

export const sessionReportSchema = z.object({
  session: sessionSchema,
  unit: z.object({ id: z.string(), title: z.string(), status: unitStatusSchema }),
  /** null until the post-session job created it. */
  analysis: analysisSchema.nullable(),
  metrics: sessionMetricsSchema.nullable(),
  hints: z.object({
    total: z.number().int(),
    byLevel: z.object({ '1': hintCountsSchema, '2': hintCountsSchema, '3': hintCountsSchema }),
  }),
  targets: z.object({
    grammar: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        correct: z.number().int(),
        total: z.number().int(),
      }),
    ),
    vocab: z.array(z.object({ id: z.string(), lemma: z.string(), used: z.boolean() })),
  }),
  recurringErrors: z.array(
    z.object({
      category: z.string(),
      count: z.number().int(),
      examples: z.array(z.object({ original: z.string(), corrected: z.string() })),
    }),
  ),
  /** Story retelling: the story's words and whether you used them. */
  story: z
    .object({
      id: z.string(),
      title: z.string(),
      words: z.array(z.object({ lemma: z.string(), used: z.boolean() })),
    })
    .nullable(),
  /** Words from newVocab already added as review cards. */
  wordsInReview: z.array(z.string()),
  utterances: z.array(utteranceSchema),
});
export type SessionReport = z.infer<typeof sessionReportSchema>;
