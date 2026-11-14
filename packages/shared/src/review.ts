import { z } from 'zod';

export const reviewGradeSchema = z.enum(['again', 'hard', 'good', 'easy']);
export type ReviewGrade = z.infer<typeof reviewGradeSchema>;

export const reviewItemSchema = z.object({
  id: z.string(),
  type: z.enum(['word', 'correction']),
  front: z.string(),
  back: z.string(),
  /** Corrected sentence to compare a spoken answer with (correction cards). */
  answer: z.string().nullable(),
  reps: z.number().int(),
  lapses: z.number().int(),
  intervalDays: z.number(),
  dueAt: z.string(),
});
export type ReviewItem = z.infer<typeof reviewItemSchema>;

export const reviewDueResponseSchema = z.object({
  items: z.array(reviewItemSchema),
  dueCount: z.number().int(),
  totalCount: z.number().int(),
});
export type ReviewDueResponse = z.infer<typeof reviewDueResponseSchema>;

export const gradeBodySchema = z.object({ grade: reviewGradeSchema });

export const addWordsBodySchema = z.object({
  sessionId: z.string().uuid(),
  words: z.array(z.string().min(1)).min(1).max(20),
});

export const addWordsResponseSchema = z.object({
  added: z.number().int(),
  skipped: z.number().int(),
});

export const spokenCheckResponseSchema = z.object({
  transcript: z.string(),
  /** Token-set similarity with the corrected sentence, 0..1. */
  similarity: z.number(),
  verdict: z.enum(['correct', 'close', 'wrong']),
});
export type SpokenCheckResponse = z.infer<typeof spokenCheckResponseSchema>;
