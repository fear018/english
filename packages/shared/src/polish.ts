import { z } from 'zod';

const nonEmpty = z.string().trim().min(1);
const id = z.string().regex(/^[a-z0-9-]+$/);

/** The levels of the Polish course, in learning order: one file each. */
export const POLISH_LEVELS = ['a0', 'a1'] as const;
export type PolishLevel = (typeof POLISH_LEVELS)[number];

/** The tabs of the Polish course a day of the plan can point to. */
export const POLISH_TABS = ['reading', 'words', 'phrases', 'dialogues', 'grammar'] as const;
export const polishTabSchema = z.enum(POLISH_TABS);
export type PolishTab = z.infer<typeof polishTabSchema>;

/** Polish text with its Russian translation. */
const sourceLine = z.object({ pl: nonEmpty, ru: nonEmpty }).strict();
/** The same on the site: `read` is how to say it in Russian letters, added by the export. */
const siteLine = sourceLine.extend({ read: nonEmpty });
export type PolishLine = z.infer<typeof siteLine>;

/** The whole course, for lines without (`curriculum/`) or with (site) the reading hint. */
function courseSchema<L extends z.ZodType>(line: L) {
  const block = z.discriminatedUnion('kind', [
    z
      .object({
        kind: z.literal('heading'),
        /** 2 = a rule of the topic, 3 = a part of a rule. */
        level: z.union([z.literal(2), z.literal(3)]),
        text: nonEmpty,
      })
      .strict(),
    /** An explanation in Russian. `**…**` is bold everywhere. */
    z.object({ kind: z.literal('text'), text: nonEmpty }).strict(),
    z.object({ kind: z.literal('list'), items: z.array(nonEmpty).min(1) }).strict(),
    z.object({ kind: z.literal('examples'), items: z.array(line).min(1) }).strict(),
    /** The first row is the header. */
    z.object({ kind: z.literal('table'), rows: z.array(z.array(nonEmpty).min(2)).min(2) }).strict(),
  ]);
  const topic = z.object({ id, title: nonEmpty, blocks: z.array(block).min(1) }).strict();
  const group = z
    .object({
      id,
      title: nonEmpty,
      /** A short note in Russian on how the group works. */
      note: nonEmpty.optional(),
      items: z.array(z.object({ line, example: line.optional() }).strict()).min(1),
    })
    .strict();
  const dialogue = z
    .object({
      id,
      title: nonEmpty,
      /** Where we are and who talks, in Russian. */
      situation: nonEmpty,
      lines: z.array(z.object({ who: nonEmpty, line }).strict()).min(2),
    })
    .strict();
  const day = z
    .object({
      title: nonEmpty,
      /** What to do, in Russian. */
      task: nonEmpty,
      links: z.array(z.object({ tab: polishTabSchema, id }).strict()).min(1),
    })
    .strict();
  return z
    .object({
      plan: z.array(day).min(1),
      reading: z.array(topic),
      words: z.array(group),
      phrases: z.array(group),
      dialogues: z.array(dialogue),
      grammar: z.array(topic),
    })
    .strict()
    .superRefine((course, ctx) => {
      for (const tab of POLISH_TABS) {
        const ids = course[tab].map((part) => part.id);
        for (const twice of ids.filter((v, i) => ids.indexOf(v) !== i)) {
          ctx.addIssue({ code: 'custom', message: `${tab}: "${twice}" is listed twice` });
        }
        const planned = new Set(
          course.plan.flatMap((d) => d.links.filter((l) => l.tab === tab).map((l) => l.id)),
        );
        for (const missing of [...planned].filter((v) => !ids.includes(v))) {
          ctx.addIssue({ code: 'custom', message: `plan: no "${missing}" in ${tab}` });
        }
        for (const unplanned of ids.filter((v) => !planned.has(v))) {
          ctx.addIssue({ code: 'custom', message: `plan: "${unplanned}" of ${tab} is in no day` });
        }
      }
    });
}

/** `curriculum/polish-<level>.json`. */
export const polishCourseFileSchema = courseSchema(sourceLine);
export type PolishCourseFile = z.infer<typeof polishCourseFileSchema>;

/** The site's `polish-<level>.json`. */
export const polishCourseSchema = courseSchema(siteLine);
export type PolishCourse = z.infer<typeof polishCourseSchema>;
export type PolishTopic = PolishCourse['reading'][number];
export type PolishBlock = PolishTopic['blocks'][number];
export type PolishGroup = PolishCourse['words'][number];
export type PolishDialogue = PolishCourse['dialogues'][number];
