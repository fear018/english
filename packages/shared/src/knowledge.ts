import { z } from 'zod';

export const grammarStatusSchema = z.enum(['not_started', 'practising', 'mastered']);
export type GrammarStatus = z.infer<typeof grammarStatusSchema>;

/** CEFR bands shown to a B1→B2 learner. */
export const CEFR_BANDS = ['A1-A2', 'B1', 'B2', 'C1-C2'] as const;
export const cefrBandSchema = z.enum(CEFR_BANDS);
export type CefrBand = z.infer<typeof cefrBandSchema>;

const bandCountsSchema = z.object({
  'A1-A2': z.number().int(),
  B1: z.number().int(),
  B2: z.number().int(),
  'C1-C2': z.number().int(),
});
export type BandCounts = z.infer<typeof bandCountsSchema>;

export const knowledgeGrammarSchema = z.object({
  id: z.string(),
  unitId: z.string(),
  unitOrder: z.number().int(),
  unitTitle: z.string(),
  name: z.string(),
  reference: z.string(),
  description: z.string(),
  status: grammarStatusSchema,
  correct: z.number().int(),
  total: z.number().int(),
  /** correct / total, null before the first use. */
  accuracy: z.number().nullable(),
  required: z.number().int(),
  /** Latest uses (newest first). */
  examples: z.array(z.object({ excerpt: z.string(), correct: z.boolean(), at: z.string() })),
});
export type KnowledgeGrammar = z.infer<typeof knowledgeGrammarSchema>;

export const knowledgeWordSchema = z.object({
  id: z.string(),
  unitId: z.string(),
  unitOrder: z.number().int(),
  unitTitle: z.string(),
  lemma: z.string(),
  pos: z.string(),
  uses: z.number().int(),
  lastExcerpt: z.string().nullable(),
  /** CEFR level from the imported word list, if any. */
  level: z.string().nullable(),
});
export type KnowledgeWord = z.infer<typeof knowledgeWordSchema>;

export const cardStrengthSchema = z.enum(['new', 'learning', 'known']);
export type CardStrength = z.infer<typeof cardStrengthSchema>;

export const knowledgeCardSchema = z.object({
  id: z.string(),
  word: z.string(),
  meaning: z.string(),
  strength: cardStrengthSchema,
  intervalDays: z.number(),
  reps: z.number().int(),
});
export type KnowledgeCard = z.infer<typeof knowledgeCardSchema>;

export const cefrSessionSchema = z.object({
  sessionId: z.string(),
  startedAt: z.string(),
  mode: z.enum(['practice', 'vlog_record']),
  /** Distinct content words per band. */
  bands: bandCountsSchema,
  /** Distinct content words not in the word list. */
  unlisted: z.number().int(),
});
export type CefrSession = z.infer<typeof cefrSessionSchema>;

export const CEFR_LEVEL_LIST = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export const cefrLevelSchema = z.enum(CEFR_LEVEL_LIST);
export type CefrLevelValue = z.infer<typeof cefrLevelSchema>;

export const profileGrammarItemSchema = z.object({
  code: z.string(),
  name: z.string(),
  category: z.string(),
  level: cefrLevelSchema,
  /** egp = Cambridge English Grammar Profile; editorial = assigned by the app. */
  levelSource: z.string(),
  /** spoken = everyday speech; formal = written, formal or British (not needed to speak). */
  register: z.enum(['spoken', 'formal']),
  /** What people say instead in everyday American speech (formal items). */
  spokenAlternative: z.string().nullable(),
  correct: z.number().int(),
  total: z.number().int(),
  status: grammarStatusSchema,
  lastExcerpt: z.string().nullable(),
});
export type ProfileGrammarItem = z.infer<typeof profileGrammarItemSchema>;

export const profileVocabLevelSchema = z.object({
  level: cefrLevelSchema,
  /** Distinct words of this level you have used in any session. */
  used: z.number().int(),
  /** Words of this level in the profile list. */
  listSize: z.number().int(),
  /** A few of your words at this level (most frequent first). */
  sample: z.array(z.string()),
});
export type ProfileVocabLevel = z.infer<typeof profileVocabLevelSchema>;

/** Progress against the Oxford 3000 / 5000 (A1–C1). */
export const oxfordProgressSchema = z.object({
  /** Distinct Oxford words you have used in any session. */
  used: z.number().int(),
  /** Single-word headwords in the list. */
  total: z.number().int(),
  levels: z.array(
    z.object({ level: cefrLevelSchema, used: z.number().int(), listSize: z.number().int() }),
  ),
});
export type OxfordProgress = z.infer<typeof oxfordProgressSchema>;

export const knowledgeResponseSchema = z.object({
  profile: z.object({
    /** Profiles were imported (pnpm profiles:import). */
    available: z.boolean(),
    /** Correct uses needed to count a profile item as mastered. */
    masteredAt: z.number().int(),
    grammar: z.array(profileGrammarItemSchema),
    vocab: z.array(profileVocabLevelSchema),
    /** null when the Oxford list was not imported. */
    oxford: oxfordProgressSchema.nullable(),
  }),
  grammar: z.array(knowledgeGrammarSchema),
  words: z.array(knowledgeWordSchema),
  cards: z.array(knowledgeCardSchema),
  cefr: z.object({
    /** A word list was imported (pnpm wordlist:import). */
    available: z.boolean(),
    sessions: z.array(cefrSessionSchema),
  }),
});
export type KnowledgeResponse = z.infer<typeof knowledgeResponseSchema>;
