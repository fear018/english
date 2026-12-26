import { z } from 'zod';

const nonEmpty = z.string().trim().min(1);

export const COLLOCATION_LEVELS = ['B1', 'B2', 'C1'] as const;
export const collocationLevelSchema = z.enum(COLLOCATION_LEVELS);
export type CollocationLevel = z.infer<typeof collocationLevelSchema>;

export const collocationSchema = z
  .object({
    /** The collocation as you'd say it ("make a decision"). */
    text: nonEmpty,
    /** Russian translation. */
    ru: nonEmpty,
    level: collocationLevelSchema,
    /** One short everyday example. */
    example: nonEmpty,
    /** The usual mistake of Russian speakers ("do a decision"), if there is a typical one. */
    wrong: nonEmpty.optional(),
  })
  .strict();
export type Collocation = z.infer<typeof collocationSchema>;

export const collocationGroupSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    title: nonEmpty,
    /** A short note in Russian on how the group works. */
    note: nonEmpty.optional(),
    items: z.array(collocationSchema).min(1),
  })
  .strict();
export type CollocationGroup = z.infer<typeof collocationGroupSchema>;

/** `curriculum/collocations.json` and the site's `collocations.json`: groups in the order shown. */
export const collocationGuideSchema = z
  .object({ groups: z.array(collocationGroupSchema).min(1) })
  .strict()
  .superRefine((guide, ctx) => {
    const ids = new Set<string>();
    const texts = new Set<string>();
    for (const group of guide.groups) {
      if (ids.has(group.id)) {
        ctx.addIssue({ code: 'custom', message: `group "${group.id}" is listed twice` });
      }
      ids.add(group.id);
      for (const { text } of group.items) {
        const key = text.toLowerCase();
        if (texts.has(key)) ctx.addIssue({ code: 'custom', message: `"${text}" is listed twice` });
        texts.add(key);
      }
    }
  });
export type CollocationGuide = z.infer<typeof collocationGuideSchema>;
