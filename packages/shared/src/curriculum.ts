import { z } from 'zod';
import { levelSchema } from './settings.js';

const slug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, digits and dashes (kebab-case)');

const nonEmpty = z.string().trim().min(1);

export const PARTS_OF_SPEECH = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'phrasal_verb',
  'phrase',
  'preposition',
  'conjunction',
] as const;
export const partOfSpeechSchema = z.enum(PARTS_OF_SPEECH);
export type PartOfSpeech = z.infer<typeof partOfSpeechSchema>;

export const grammarTargetFileSchema = z.object({
  id: slug,
  name: nonEmpty,
  /** Where to read about it, e.g. "English Grammar in Use, Unit 3". */
  reference: nonEmpty,
  description: nonEmpty,
  examples: z.array(nonEmpty).min(1),
  /** Instruction for the grammar detector: what counts as correct use. */
  detection_hint: nonEmpty,
});
export type GrammarTargetFile = z.infer<typeof grammarTargetFileSchema>;

export const vocabTargetFileSchema = z.object({
  /** Dictionary form, lowercase. Multi-word items allowed ("get up"). */
  lemma: z
    .string()
    .trim()
    .min(1)
    .refine((v) => v === v.toLowerCase(), 'Lemma must be lowercase'),
  pos: partOfSpeechSchema,
  example: nonEmpty,
});
export type VocabTargetFile = z.infer<typeof vocabTargetFileSchema>;

/** IELTS-style Part 2 task: "Describe…" with points to cover. */
export const cueCardSchema = z.object({
  /** e.g. "Describe a place where you like to relax." */
  title: nonEmpty,
  /** "You should say:" points, e.g. "where it is". */
  points: z.array(nonEmpty).min(2).max(5),
  /** e.g. "and explain why you like it there." */
  closing: nonEmpty,
});
export type CueCard = z.infer<typeof cueCardSchema>;

/** One curriculum unit file in `curriculum/units/*.json`. */
export const unitFileSchema = z
  .object({
    id: slug,
    order: z.number().int().min(1),
    title: nonEmpty,
    level: levelSchema,
    vlog_theme: nonEmpty,
    conversation_topics: z.array(nonEmpty).min(1),
    warmup_prompts: z.array(nonEmpty).min(1),
    /** Part 2 cards (rotate per session). */
    cue_cards: z.array(cueCardSchema).min(1).max(6),
    /** Part 3 discussion questions (broader, "why", compare, opinion). */
    discussion_questions: z.array(nonEmpty).min(3).max(12),
    grammar_targets: z.array(grammarTargetFileSchema).min(1).max(3),
    vocab_targets: z.array(vocabTargetFileSchema).min(1).max(20),
  })
  .strict()
  .superRefine((unit, ctx) => {
    const grammarIds = new Set<string>();
    unit.grammar_targets.forEach((target, index) => {
      if (grammarIds.has(target.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['grammar_targets', index, 'id'],
          message: `Duplicate grammar target id "${target.id}"`,
        });
      }
      grammarIds.add(target.id);
    });
    const vocabKeys = new Set<string>();
    unit.vocab_targets.forEach((target, index) => {
      const key = `${target.lemma}|${target.pos}`;
      if (vocabKeys.has(key)) {
        ctx.addIssue({
          code: 'custom',
          path: ['vocab_targets', index, 'lemma'],
          message: `Duplicate vocab target "${target.lemma}" (${target.pos})`,
        });
      }
      vocabKeys.add(key);
    });
  });
export type UnitFile = z.infer<typeof unitFileSchema>;

/** Stable DB ids derived from file content. */
export function grammarTargetId(unitId: string, targetId: string): string {
  return `${unitId}:${targetId}`;
}

export function vocabTargetId(unitId: string, lemma: string, pos: string): string {
  return `${unitId}:${lemma.replace(/\s+/g, '_')}:${pos}`;
}

/* ---------- API ---------- */

export const unitStatusSchema = z.enum(['locked', 'active', 'completed']);
export type UnitStatus = z.infer<typeof unitStatusSchema>;

export const grammarTargetSchema = z.object({
  id: z.string(),
  key: z.string(),
  name: z.string(),
  reference: z.string(),
  description: z.string(),
  examples: z.array(z.string()),
  detectionHint: z.string(),
});
export type GrammarTarget = z.infer<typeof grammarTargetSchema>;

export const vocabTargetSchema = z.object({
  id: z.string(),
  lemma: z.string(),
  pos: z.string(),
  example: z.string(),
});
export type VocabTarget = z.infer<typeof vocabTargetSchema>;

export const unitProgressSchema = z.object({
  practiceSessions: z.number().int(),
  /** Correct uses per grammar target id across the unit's sessions. */
  grammarCorrect: z.record(z.string(), z.number().int()),
  /** Vocab target ids used at least once. */
  vocabUsed: z.array(z.string()),
  /** Share of vocab targets used at least once (0..1). */
  vocabCoverage: z.number(),
  completedAt: z.string().nullable(),
});
export type UnitProgress = z.infer<typeof unitProgressSchema>;

export const unitSummarySchema = z.object({
  id: z.string(),
  order: z.number().int(),
  title: z.string(),
  level: levelSchema,
  vlogTheme: z.string(),
  status: unitStatusSchema,
  grammarTargets: z.array(z.object({ id: z.string(), name: z.string() })),
  vocabCount: z.number().int(),
  progress: unitProgressSchema,
  /** Requirements from R-30, so the UI can show "x / y". */
  requirements: z.object({
    grammarCorrectMin: z.number().int(),
    vocabCoverageMin: z.number(),
    practiceSessionsMin: z.number().int(),
  }),
});
export type UnitSummary = z.infer<typeof unitSummarySchema>;

export const unitListResponseSchema = z.object({ units: z.array(unitSummarySchema) });
export type UnitListResponse = z.infer<typeof unitListResponseSchema>;

export const unitDetailSchema = unitSummarySchema.extend({
  conversationTopics: z.array(z.string()),
  warmupPrompts: z.array(z.string()),
  cueCards: z.array(cueCardSchema),
  discussionQuestions: z.array(z.string()),
  grammar: z.array(grammarTargetSchema),
  vocab: z.array(vocabTargetSchema),
});
export type UnitDetail = z.infer<typeof unitDetailSchema>;
