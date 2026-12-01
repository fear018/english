import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

/* ---------- enums ---------- */

export const levelEnum = pgEnum('level', ['B1', 'B2']);
export const cefrLevelEnum = pgEnum('cefr_level', ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();

/* ---------- curriculum ---------- */

/** Topic units (curriculum/units/*.json): stories belong to one; their order drives the path. */
export const units = pgTable(
  'units',
  {
    id: text('id').primaryKey(),
    order: integer('order').notNull(),
    title: text('title').notNull(),
    level: levelEnum('level').notNull(),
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

/** Stories the learner marked as read (the reading path's progress). */
export const storyReads = pgTable('story_reads', {
  storyId: text('story_id')
    .primaryKey()
    .references(() => stories.id, { onDelete: 'cascade' }),
  readAt: timestamp('read_at', { withTimezone: true }).notNull().defaultNow(),
});

/* ---------- reference data ---------- */

export const vocabLevels = pgTable(
  'vocab_levels',
  {
    id: serial('id').primaryKey(),
    word: text('word').notNull(),
    pos: text('pos').notNull().default(''),
    level: cefrLevelEnum('level').notNull(),
    /** oxford = Oxford 3000/5000; profile = CEFR-J / Octanove. */
    source: text('source').notNull().default('profile'),
  },
  (table) => [uniqueIndex('vocab_levels_word_pos_uq').on(table.word, table.pos)],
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

/** Model calls made by the content scripts (tokens and latency, for costs). */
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
    createdAt: createdAt(),
  },
  (table) => [index('llm_calls_created_at_idx').on(table.createdAt)],
);

/** Every table, for tests that truncate between cases. */
export const TABLE_NAMES = [
  'units',
  'stories',
  'story_words',
  'story_grammar',
  'story_reads',
  'vocab_levels',
  'grammar_profile_items',
  'llm_calls',
] as const;
