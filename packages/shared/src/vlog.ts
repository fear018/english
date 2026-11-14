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

/** R-40: overlay lines are one line of at most `maxWords` words. */
export function toCue(text: string, maxWords = 8): string {
  const words = text.trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
  if (words.length <= maxWords) return words.join(' ');
  return `${words
    .slice(0, maxWords)
    .join(' ')
    .replace(/[,;:.]$/, '')}…`;
}

/** R-42 story arc: opening → outline points → personal reaction or twist → closing. */
export function buildArc(outline: VlogOutline, maxWords = 8): ArcItem[] {
  return [
    { kind: 'opening', text: outline.opening, cue: toCue(`Start: ${outline.opening}`, maxWords) },
    ...outline.points.map((p) => ({
      kind: 'point' as const,
      text: [p.text, ...p.phrases].join(' '),
      cue: toCue(p.text, maxWords),
    })),
    {
      kind: 'reaction' as const,
      text: 'How did you feel about it? What surprised you? A personal reaction or a twist.',
      cue: toCue('Your reaction: how did it feel?', maxWords),
    },
    { kind: 'closing', text: outline.closing, cue: toCue(`Finish: ${outline.closing}`, maxWords) },
  ];
}
