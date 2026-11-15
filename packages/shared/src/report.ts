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
});
export type SessionMetrics = z.infer<typeof sessionMetricsSchema>;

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
  /** Words from newVocab already added as review cards. */
  wordsInReview: z.array(z.string()),
  utterances: z.array(utteranceSchema),
});
export type SessionReport = z.infer<typeof sessionReportSchema>;
