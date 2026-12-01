import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  serial,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

/* ---------- enums ---------- */

export const levelEnum = pgEnum('level', ['B1', 'B2']);
export const cefrLevelEnum = pgEnum('cefr_level', ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
export const unitStatusEnum = pgEnum('unit_status', ['locked', 'active', 'completed']);
export const sessionModeEnum = pgEnum('session_mode', ['practice', 'vlog_prep', 'vlog_record']);
export const sessionStatusEnum = pgEnum('session_status', ['active', 'ended']);
export const speakerEnum = pgEnum('speaker', ['user', 'ai']);
export const hintStatusEnum = pgEnum('hint_status', ['active', 'used', 'partial', 'ignored']);
export const hintTriggerEnum = pgEnum('hint_trigger', ['silence', 'manual']);
export const targetTypeEnum = pgEnum('target_type', ['grammar', 'vocab']);
export const analysisStatusEnum = pgEnum('analysis_status', ['pending', 'done', 'failed']);
export const reviewItemTypeEnum = pgEnum('review_item_type', ['word', 'correction']);
export const reviewGradeEnum = pgEnum('review_grade', ['again', 'hard', 'good', 'easy']);
export const recordingStatusEnum = pgEnum('recording_status', ['recording', 'complete']);
export const correctionModeEnum = pgEnum('correction_mode', ['repeat', 'show', 'off']);

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();

/* ---------- JSON shapes stored in jsonb columns ---------- */

export interface WordTiming {
  word: string;
  start: number;
  end: number;
  confidence?: number;
}

export interface AnalysisError {
  original: string;
  corrected: string;
  explanation: string;
  category: string;
}

export interface AnalysisRewrite {
  original: string;
  natural: string;
}

export interface NewVocabCandidate {
  word: string;
  meaning: string;
  example: string;
}

export interface RecurringError {
  category: string;
  count: number;
  examples: { original: string; corrected: string }[];
}

export interface CueCardJson {
  title: string;
  points: string[];
  closing: string;
}

export interface CriterionScore {
  band: number;
  comment: string;
}

export interface SpeakingCriteria {
  fluency: CriterionScore;
  lexical: CriterionScore;
  grammar: CriterionScore;
  tips: string[];
}

export interface OutlinePoint {
  text: string;
  phrases: string[];
}

/* ---------- settings ---------- */

/**
 * Single row of user settings (section 7). The row id is always 1.
 * practice_days and vlog_day use ISO weekdays: 1 = Monday ... 7 = Sunday.
 */
export const settings = pgTable(
  'settings',
  {
    id: integer('id').primaryKey().default(1),
    level: levelEnum('level').notNull().default('B1'),
    cohostStyle: text('cohost_style')
      .notNull()
      .default(
        'Warm and upbeat, like a friendly American friend: curious, positive, a bit playful, talks in everyday American English.',
      ),
    hintSilenceMs: integer('hint_silence_ms').notNull().default(3000),
    maxL3Hints: integer('max_l3_hints').notNull().default(5),
    practiceDays: integer('practice_days')
      .array()
      .notNull()
      .default(sql`'{1,2,3,4}'::integer[]`),
    vlogDay: integer('vlog_day').notNull().default(5),
    correctionMode: correctionModeEnum('correction_mode').notNull().default('repeat'),
    updatedAt: updatedAt(),
  },
  (table) => [
    check('settings_single_row', sql`${table.id} = 1`),
    check('settings_vlog_day_range', sql`${table.vlogDay} between 1 and 7`),
  ],
);

/* ---------- curriculum ---------- */

export const units = pgTable(
  'units',
  {
    id: text('id').primaryKey(),
    order: integer('order').notNull(),
    title: text('title').notNull(),
    level: levelEnum('level').notNull(),
    vlogTheme: text('vlog_theme').notNull(),
    conversationTopics: jsonb('conversation_topics').$type<string[]>().notNull(),
    warmupPrompts: jsonb('warmup_prompts').$type<string[]>().notNull(),
    cueCards: jsonb('cue_cards').$type<CueCardJson[]>().notNull().default([]),
    discussionQuestions: jsonb('discussion_questions').$type<string[]>().notNull().default([]),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('units_order_idx').on(table.order)],
);

export interface StoryGlossJson {
  text: string;
  lemma: string;
  meaning: string;
  ru: string;
}

/** One translated sentence of a story (see `sentenceTranslationSchema` in shared). */
export interface StorySentenceJson {
  text: string;
  ru: string;
  words: Record<string, string>;
  phrases: { text: string; ru: string }[];
}

/** Reading stories (curriculum/stories/*.json, loaded by curriculum:sync). */
export const stories = pgTable(
  'stories',
  {
    id: text('id').primaryKey(),
    order: integer('order').notNull(),
    title: text('title').notNull(),
    level: text('level').notNull(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.id),
    summary: text('summary').notNull(),
    paragraphs: jsonb('paragraphs').$type<string[]>().notNull(),
    glossary: jsonb('glossary').$type<StoryGlossJson[]>().notNull(),
    retellPoints: jsonb('retell_points').$type<string[]>().notNull(),
    questions: jsonb('questions').$type<string[]>().notNull(),
    /** Precomputed reader translation (sentences per paragraph); null when not translated. */
    translation: jsonb('translation').$type<StorySentenceJson[][]>(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('stories_order_idx').on(table.order)],
);

/** Oxford 5000 words occurring in each story (computed by curriculum:sync). */
export const storyWords = pgTable(
  'story_words',
  {
    storyId: text('story_id')
      .notNull()
      .references(() => stories.id, { onDelete: 'cascade' }),
    /** Oxford headword. */
    word: text('word').notNull(),
    /** First sentence of the story with the word. */
    sentence: text('sentence').notNull(),
    /** The word form used in that sentence ("spotted"). */
    token: text('token').notNull().default(''),
    /** Russian for the word in that sentence (reader translation), if translated. */
    ru: text('ru'),
    /** How many times the word occurs in the story. */
    count: integer('count').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.storyId, table.word] }),
    index('story_words_word_idx').on(table.word),
  ],
);

/** Grammar profile items used in each story (precomputed, loaded by curriculum:sync). */
export const storyGrammar = pgTable(
  'story_grammar',
  {
    storyId: text('story_id')
      .notNull()
      .references(() => stories.id, { onDelete: 'cascade' }),
    itemCode: text('item_code')
      .notNull()
      .references(() => grammarProfileItems.code, { onDelete: 'cascade' }),
    /** Example sentence of the story. */
    sentence: text('sentence').notNull(),
    /** Words of the sentence that form the structure. */
    match: text('match').notNull().default(''),
  },
  (table) => [
    primaryKey({ columns: [table.storyId, table.itemCode] }),
    index('story_grammar_item_idx').on(table.itemCode),
  ],
);

/** id is `${unitId}:${key}` so it stays stable and unique across units. */
export const grammarTargets = pgTable(
  'grammar_targets',
  {
    id: text('id').primaryKey(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    name: text('name').notNull(),
    reference: text('reference').notNull(),
    description: text('description').notNull(),
    examples: jsonb('examples').$type<string[]>().notNull(),
    detectionHint: text('detection_hint').notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    index('grammar_targets_unit_id_idx').on(table.unitId),
    uniqueIndex('grammar_targets_unit_key_uq').on(table.unitId, table.key),
  ],
);

/** id is `${unitId}:${lemma}:${pos}`. */
export const vocabTargets = pgTable(
  'vocab_targets',
  {
    id: text('id').primaryKey(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.id, { onDelete: 'cascade' }),
    lemma: text('lemma').notNull(),
    pos: text('pos').notNull(),
    example: text('example').notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    index('vocab_targets_unit_id_idx').on(table.unitId),
    uniqueIndex('vocab_targets_unit_lemma_pos_uq').on(table.unitId, table.lemma, table.pos),
  ],
);

export const unitProgress = pgTable('unit_progress', {
  unitId: text('unit_id')
    .primaryKey()
    .references(() => units.id, { onDelete: 'cascade' }),
  status: unitStatusEnum('status').notNull().default('locked'),
  practiceSessions: integer('practice_sessions').notNull().default(0),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  updatedAt: updatedAt(),
});

/* ---------- live sessions ---------- */

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    mode: sessionModeEnum('mode').notNull(),
    unitId: text('unit_id')
      .notNull()
      .references(() => units.id),
    status: sessionStatusEnum('status').notNull().default('active'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    rollingSummary: text('rolling_summary'),
    /** Free-dialog topic of a practice session (also used for its model story). */
    topic: text('topic'),
    /** Highest turn index already folded into rolling_summary. */
    summarizedThroughTurn: integer('summarized_through_turn').notNull().default(-1),
    /** Effective level 3 cap for this session after fading (R-13, R-20). */
    effectiveMaxL3: integer('effective_max_l3'),
    /** Level 3 hints only on manual request (R-21). */
    l3ManualOnly: boolean('l3_manual_only').notNull().default(false),
    /** vlog_record sessions point at the vlog_prep session whose outline they use. */
    prepSessionId: uuid('prep_session_id').references((): AnyPgColumn => sessions.id, {
      onDelete: 'set null',
    }),
    /** Story retelling sessions (practice mode) point at the story. */
    storyId: text('story_id').references(() => stories.id),
  },
  (table) => [
    index('sessions_unit_id_idx').on(table.unitId),
    index('sessions_started_at_idx').on(table.startedAt),
  ],
);

export const utterances = pgTable(
  'utterances',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    speaker: speakerEnum('speaker').notNull(),
    turnIndex: integer('turn_index').notNull(),
    text: text('text').notNull(),
    startMs: integer('start_ms'),
    endMs: integer('end_ms'),
    words: jsonb('words').$type<WordTiming[]>(),
    /** Session phase when it was said (e.g. monologue). */
    phase: text('phase'),
    createdAt: createdAt(),
  },
  (table) => [index('utterances_session_id_idx').on(table.sessionId, table.turnIndex)],
);

export const hints = pgTable(
  'hints',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    turnIndex: integer('turn_index').notNull(),
    level: smallint('level').notNull(),
    text: text('text').notNull(),
    targetIds: jsonb('target_ids').$type<string[]>().notNull().default([]),
    trigger: hintTriggerEnum('trigger').notNull(),
    status: hintStatusEnum('status').notNull().default('active'),
    utteranceId: uuid('utterance_id').references(() => utterances.id, { onDelete: 'set null' }),
    shownAt: timestamp('shown_at', { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  },
  (table) => [
    index('hints_session_id_idx').on(table.sessionId),
    check('hints_level_range', sql`${table.level} between 1 and 3`),
  ],
);

export const targetUsages = pgTable(
  'target_usages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    utteranceId: uuid('utterance_id')
      .notNull()
      .references(() => utterances.id, { onDelete: 'cascade' }),
    targetType: targetTypeEnum('target_type').notNull(),
    /** grammar_targets.id or vocab_targets.id depending on target_type. */
    targetId: text('target_id').notNull(),
    correct: boolean('correct').notNull(),
    excerpt: text('excerpt').notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index('target_usages_session_id_idx').on(table.sessionId),
    index('target_usages_target_id_idx').on(table.targetId),
  ],
);

/* ---------- post-session ---------- */

export const sessionAnalyses = pgTable('session_analyses', {
  sessionId: uuid('session_id')
    .primaryKey()
    .references(() => sessions.id, { onDelete: 'cascade' }),
  status: analysisStatusEnum('status').notNull().default('pending'),
  errors: jsonb('errors').$type<AnalysisError[]>().notNull().default([]),
  rewrites: jsonb('rewrites').$type<AnalysisRewrite[]>().notNull().default([]),
  newVocab: jsonb('new_vocab').$type<NewVocabCandidate[]>().notNull().default([]),
  cleanedTranscript: text('cleaned_transcript'),
  /** IELTS-style speaking criteria estimate. */
  criteria: jsonb('criteria').$type<SpeakingCriteria | null>(),
  model: text('model'),
  attempts: integer('attempts').notNull().default(0),
  errorMessage: text('error_message'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const sessionMetrics = pgTable('session_metrics', {
  sessionId: uuid('session_id')
    .primaryKey()
    .references(() => sessions.id, { onDelete: 'cascade' }),
  speakingMs: integer('speaking_ms').notNull(),
  words: integer('words').notNull(),
  wpm: real('wpm').notNull(),
  uniqueLemmas: integer('unique_lemmas').notNull(),
  errorsPer100: real('errors_per_100').notNull(),
  l3Share: real('l3_share').notNull(),
  targetAccuracy: real('target_accuracy'),
  avgAnswerWords: real('avg_answer_words').notNull().default(0),
  longestAnswerWords: integer('longest_answer_words').notNull().default(0),
  /** Part 2 talk: words and speaking time. */
  monologueWords: integer('monologue_words').notNull().default(0),
  monologueMs: integer('monologue_ms').notNull().default(0),
  /** Average of the IELTS-style criteria bands (estimate). */
  estimatedBand: real('estimated_band'),
  createdAt: createdAt(),
});

export const learnerProfile = pgTable(
  'learner_profile',
  {
    id: integer('id').primaryKey().default(1),
    recurringErrors: jsonb('recurring_errors').$type<RecurringError[]>().notNull().default([]),
    updatedAt: updatedAt(),
  },
  (table) => [check('learner_profile_single_row', sql`${table.id} = 1`)],
);

/* ---------- review ---------- */

export const reviewItems = pgTable(
  'review_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    type: reviewItemTypeEnum('type').notNull(),
    front: text('front').notNull(),
    back: text('back').notNull(),
    /** Normalized key that prevents duplicate cards (T-41). */
    dedupeKey: text('dedupe_key').notNull(),
    sourceSessionId: uuid('source_session_id').references(() => sessions.id, {
      onDelete: 'set null',
    }),
    ease: real('ease').notNull().default(2.5),
    intervalDays: real('interval_days').notNull().default(0),
    reps: integer('reps').notNull().default(0),
    lapses: integer('lapses').notNull().default(0),
    dueAt: timestamp('due_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (table) => [
    index('review_items_due_at_idx').on(table.dueAt),
    index('review_items_source_session_id_idx').on(table.sourceSessionId),
    uniqueIndex('review_items_type_dedupe_uq').on(table.type, table.dedupeKey),
  ],
);

export const reviewLogs = pgTable(
  'review_logs',
  {
    id: serial('id').primaryKey(),
    reviewItemId: uuid('review_item_id')
      .notNull()
      .references(() => reviewItems.id, { onDelete: 'cascade' }),
    grade: reviewGradeEnum('grade').notNull(),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('review_logs_item_idx').on(table.reviewItemId),
    index('review_logs_reviewed_at_idx').on(table.reviewedAt),
  ],
);

/* ---------- vlog ---------- */

/** Keyed by the vlog_prep session that produced the outline. */
export const vlogOutlines = pgTable('vlog_outlines', {
  sessionId: uuid('session_id')
    .primaryKey()
    .references(() => sessions.id, { onDelete: 'cascade' }),
  opening: text('opening').notNull(),
  points: jsonb('points').$type<OutlinePoint[]>().notNull(),
  closing: text('closing').notNull(),
  updatedAt: updatedAt(),
});

export const recordings = pgTable(
  'recordings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    filePath: text('file_path').notNull(),
    mime: text('mime').notNull(),
    status: recordingStatusEnum('status').notNull().default('recording'),
    durationMs: integer('duration_ms'),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull().default(0),
    createdAt: createdAt(),
  },
  (table) => [index('recordings_session_id_idx').on(table.sessionId)],
);

/* ---------- reference data and logs ---------- */

export const vocabLevels = pgTable(
  'vocab_levels',
  {
    id: serial('id').primaryKey(),
    word: text('word').notNull(),
    pos: text('pos').notNull().default(''),
    level: cefrLevelEnum('level').notNull(),
    /** oxford = Oxford 3000/5000; profile = CEFR-J / Octanove; custom = pnpm wordlist:import. */
    source: text('source').notNull().default('profile'),
  },
  (table) => [uniqueIndex('vocab_levels_word_pos_uq').on(table.word, table.pos)],
);

export const llmCalls = pgTable(
  'llm_calls',
  {
    id: serial('id').primaryKey(),
    purpose: text('purpose').notNull(),
    model: text('model').notNull(),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    latencyMs: integer('latency_ms').notNull(),
    success: boolean('success').notNull().default(true),
    errorMessage: text('error_message'),
    sessionId: uuid('session_id').references(() => sessions.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (table) => [
    index('llm_calls_session_id_idx').on(table.sessionId),
    index('llm_calls_created_at_idx').on(table.createdAt),
  ],
);

/** Grammar items A1–C2 from the CEFR-J Grammar Profile (levels from Cambridge EGP first). */
export const grammarProfileItems = pgTable(
  'grammar_profile_items',
  {
    code: text('code').primaryKey(),
    name: text('name').notNull(),
    category: text('category').notNull(),
    level: cefrLevelEnum('level').notNull(),
    /** egp | core_inventory | cefrj | editorial */
    levelSource: text('level_source').notNull(),
    /** spoken | formal (formal, written or British: not needed for speaking) */
    register: text('register').notNull().default('spoken'),
    spokenAlternative: text('spoken_alternative'),
    sort: integer('sort').notNull(),
  },
  (table) => [index('grammar_profile_items_level_idx').on(table.level)],
);

/** Uses of profile grammar items detected after a session. */
export const grammarItemUsages = pgTable(
  'grammar_item_usages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    itemCode: text('item_code')
      .notNull()
      .references(() => grammarProfileItems.code, { onDelete: 'cascade' }),
    correct: boolean('correct').notNull(),
    excerpt: text('excerpt').notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index('grammar_item_usages_session_id_idx').on(table.sessionId),
    index('grammar_item_usages_item_idx').on(table.itemCode),
  ],
);

/** Pre-session reading material (model story) generated per session. */
export const sessionMaterials = pgTable('session_materials', {
  sessionId: uuid('session_id')
    .primaryKey()
    .references(() => sessions.id, { onDelete: 'cascade' }),
  status: analysisStatusEnum('status').notNull().default('pending'),
  content: jsonb('content').$type<unknown>(),
  model: text('model'),
  errorMessage: text('error_message'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Every table name, used by schema tests. */
export const TABLE_NAMES = [
  'settings',
  'units',
  'grammar_targets',
  'vocab_targets',
  'unit_progress',
  'sessions',
  'utterances',
  'hints',
  'target_usages',
  'session_analyses',
  'session_metrics',
  'learner_profile',
  'review_items',
  'review_logs',
  'vlog_outlines',
  'recordings',
  'vocab_levels',
  'llm_calls',
  'grammar_profile_items',
  'grammar_item_usages',
  'session_materials',
  'stories',
  'story_words',
  'story_grammar',
] as const;
