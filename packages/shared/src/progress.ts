import { z } from 'zod';
import { unitSummarySchema } from './curriculum.js';
import { sessionMetricsSchema } from './report.js';

export const progressPointSchema = z.object({
  sessionId: z.string(),
  mode: z.enum(['practice', 'vlog_record']),
  startedAt: z.string(),
  unitTitle: z.string(),
  metrics: sessionMetricsSchema,
});
export type ProgressPoint = z.infer<typeof progressPointSchema>;

export const progressResponseSchema = z.object({
  points: z.array(progressPointSchema),
  vlogComparison: z.object({ first: progressPointSchema, latest: progressPointSchema }).nullable(),
});
export type ProgressResponse = z.infer<typeof progressResponseSchema>;

export const todayResponseSchema = z.object({
  unit: unitSummarySchema.nullable(),
  /** Planned activity from the practice days and vlog day settings. */
  plan: z.enum(['practice', 'vlog', 'rest']),
  /** ISO weekday 1-7. */
  weekday: z.number().int(),
  practicedToday: z.boolean(),
  vlogDoneThisWeek: z.boolean(),
  dueReviews: z.number().int(),
  streakDays: z.number().int(),
});
export type TodayResponse = z.infer<typeof todayResponseSchema>;
