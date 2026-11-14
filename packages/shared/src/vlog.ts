import { z } from 'zod';

export const outlinePointSchema = z.object({
  text: z.string().trim().min(1).max(200),
  /** 1–2 useful phrases using unit targets. */
  phrases: z.array(z.string().trim().min(1).max(120)).max(3),
});
export type OutlinePoint = z.infer<typeof outlinePointSchema>;

export const vlogOutlineSchema = z.object({
  opening: z.string().trim().min(1).max(300),
  points: z.array(outlinePointSchema).min(1).max(6),
  closing: z.string().trim().min(1).max(300),
});
export type VlogOutline = z.infer<typeof vlogOutlineSchema>;

export const vlogOutlineResponseSchema = z.object({
  prepSessionId: z.string(),
  outline: vlogOutlineSchema.nullable(),
});

/** Story arc used by the co-host (R-42): opening → points → reaction or twist → closing. */
export const arcItemSchema = z.object({
  kind: z.enum(['opening', 'point', 'reaction', 'closing']),
  text: z.string(),
  /** Short overlay line, max 8 words (R-40). */
  cue: z.string(),
});
export type ArcItem = z.infer<typeof arcItemSchema>;

export const recordingSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  mime: z.string(),
  status: z.enum(['recording', 'complete']),
  durationMs: z.number().nullable(),
  sizeBytes: z.number(),
  url: z.string(),
  createdAt: z.string(),
});
export type Recording = z.infer<typeof recordingSchema>;

export const createRecordingBodySchema = z.object({
  sessionId: z.string().uuid(),
  mime: z.string().min(1).max(100),
});

export const completeRecordingBodySchema = z.object({ durationMs: z.number().int().nonnegative() });

export const vlogSummarySchema = z.object({
  sessionId: z.string(),
  prepSessionId: z.string().nullable(),
  unitId: z.string(),
  unitTitle: z.string(),
  startedAt: z.string(),
  status: z.enum(['active', 'ended']),
  recording: recordingSchema.nullable(),
  analysisStatus: z.enum(['pending', 'done', 'failed']).nullable(),
});
export type VlogSummary = z.infer<typeof vlogSummarySchema>;

export const vlogListResponseSchema = z.object({ vlogs: z.array(vlogSummarySchema) });

export const vlogDetailSchema = vlogSummarySchema.extend({
  outline: vlogOutlineSchema.nullable(),
});
export type VlogDetail = z.infer<typeof vlogDetailSchema>;
