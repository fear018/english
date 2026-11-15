import { z } from 'zod';

export const LEVELS = ['B1', 'B2'] as const;
export const levelSchema = z.enum(LEVELS);
export type Level = z.infer<typeof levelSchema>;

/** ISO weekday: 1 = Monday ... 7 = Sunday. */
export const isoWeekdaySchema = z.number().int().min(1).max(7);

/** repeat = pause and repeat the corrected sentence; show = card only; off = no live corrections. */
export const CORRECTION_MODES = ['repeat', 'show', 'off'] as const;
export const correctionModeSchema = z.enum(CORRECTION_MODES);
export type CorrectionMode = z.infer<typeof correctionModeSchema>;

export const settingsSchema = z.object({
  level: levelSchema,
  /** Free-text description of the co-host's manner. */
  cohostStyle: z.string().trim().min(1).max(500),
  hintSilenceMs: z.number().int().min(1000).max(20000),
  maxL3Hints: z.number().int().min(0).max(20),
  practiceDays: z
    .array(isoWeekdaySchema)
    .max(7)
    .refine((days) => new Set(days).size === days.length, 'Days must be unique'),
  vlogDay: isoWeekdaySchema,
  correctionMode: correctionModeSchema,
});
export type Settings = z.infer<typeof settingsSchema>;

/** Values from server config the client needs (read-only, section 8). */
export const runtimeConfigSchema = z.object({
  turnEndSilenceMs: z.number(),
  vadPrerollMs: z.number(),
  vadTailMs: z.number(),
  vlogPauseMs: z.number(),
  vlogOverlayMaxWords: z.number(),
  shortAnswerWords: z.number(),
  answerGoalWords: z.number(),
  mockProviders: z.boolean(),
});
export type RuntimeConfig = z.infer<typeof runtimeConfigSchema>;

export const settingsResponseSchema = z.object({
  settings: settingsSchema,
  runtime: runtimeConfigSchema,
});
export type SettingsResponse = z.infer<typeof settingsResponseSchema>;
