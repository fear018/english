import { z } from 'zod';

const nonEmpty = z.string().trim().min(1);

export const verbEntrySchema = z
  .object({
    /** Dictionary form without "to" ("look into"). */
    verb: nonEmpty,
    /** Russian translation. */
    ru: nonEmpty,
    /** One short example sentence. */
    example: nonEmpty,
  })
  .strict();
export type VerbEntry = z.infer<typeof verbEntrySchema>;

/** `curriculum/verbs.json` and the site's `verbs.json`: both lists go from common to rarer. */
export const verbListSchema = z
  .object({
    /** Verbs of work in IT. */
    it: z.array(verbEntrySchema),
    /** Verbs of everyday life. */
    everyday: z.array(verbEntrySchema),
  })
  .strict()
  .superRefine((list, ctx) => {
    const seen = new Set<string>();
    for (const { verb } of [...list.it, ...list.everyday]) {
      if (seen.has(verb)) ctx.addIssue({ code: 'custom', message: `"${verb}" is listed twice` });
      seen.add(verb);
    }
  });
export type VerbList = z.infer<typeof verbListSchema>;
