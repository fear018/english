import { z } from 'zod';
import { storyPrioritySchema } from './stories.js';

const nonEmpty = z.string().trim().min(1);

/** An example ("I am working" — "Я работаю") or a plain list line. `**…**` is bold everywhere. */
export const grammarItemSchema = z
  .object({ text: nonEmpty, /** Russian translation of an example. */ ru: nonEmpty.optional() })
  .strict();

export const grammarBlockSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('heading'),
      /** 2 = a rule of the topic, 3 = a part of a rule. */
      level: z.union([z.literal(2), z.literal(3)]),
      text: nonEmpty,
    })
    .strict(),
  z.object({ kind: z.literal('text'), text: nonEmpty }).strict(),
  z.object({ kind: z.literal('list'), items: z.array(grammarItemSchema).min(1) }).strict(),
  /** The first row is the header. */
  z.object({ kind: z.literal('table'), rows: z.array(z.array(nonEmpty).min(2)).min(2) }).strict(),
]);
export type GrammarBlock = z.infer<typeof grammarBlockSchema>;

/** Sections of the Grammar tab; topics without a time go to the last section. */
export const GRAMMAR_TIMES = ['past', 'present', 'future'] as const;
export const grammarTimeSchema = z.enum(GRAMMAR_TIMES);
export type GrammarTime = z.infer<typeof grammarTimeSchema>;

export const grammarTopicSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    title: nonEmpty,
    /** Chapter of the guide ("Tenses", "Modals"…). */
    section: nonEmpty,
    /** How often the grammar is needed in everyday speech. */
    priority: storyPrioritySchema,
    /** The time the topic is about, when it is about one (tenses, used to, should have…). */
    time: grammarTimeSchema.optional(),
    blocks: z.array(grammarBlockSchema).min(1),
  })
  .strict();
export type GrammarTopic = z.infer<typeof grammarTopicSchema>;

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 } as const;

/** `curriculum/grammar.json` and the site's `grammar.json`: from the most used topic to the rarest. */
export const grammarGuideSchema = z
  .object({ topics: z.array(grammarTopicSchema) })
  .strict()
  .superRefine(({ topics }, ctx) => {
    const seen = new Set<string>();
    let last = 0;
    for (const { id, priority } of topics) {
      if (seen.has(id)) ctx.addIssue({ code: 'custom', message: `"${id}" is listed twice` });
      seen.add(id);
      const order = PRIORITY_ORDER[priority];
      if (order < last) {
        ctx.addIssue({
          code: 'custom',
          message: `"${id}" (${priority}) comes after a rarer topic`,
        });
      }
      last = Math.max(last, order);
    }
  });
export type GrammarGuide = z.infer<typeof grammarGuideSchema>;
