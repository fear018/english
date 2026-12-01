import { z } from 'zod';

const slug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, digits and dashes (kebab-case)');

const nonEmpty = z.string().trim().min(1);

export const CEFR_LEVEL_LIST = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export const cefrLevelSchema = z.enum(CEFR_LEVEL_LIST);
export type CefrLevelValue = z.infer<typeof cefrLevelSchema>;

/** Level of a topic unit. */
export const unitLevelSchema = z.enum(['B1', 'B2']);
export type UnitLevel = z.infer<typeof unitLevelSchema>;

/**
 * One topic unit in `curriculum/units/*.json`. Stories belong to a unit; the unit order sets the
 * topic order of the reading path, and the story generator writes about its topics.
 */
export const unitFileSchema = z
  .object({
    id: slug,
    order: z.number().int().min(1),
    title: nonEmpty,
    level: unitLevelSchema,
    /** Everyday topics the stories of this unit are about. */
    conversation_topics: z.array(nonEmpty).min(1),
  })
  .strict();
export type UnitFile = z.infer<typeof unitFileSchema>;
