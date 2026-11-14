import { sql } from 'drizzle-orm';
import { check, integer, pgEnum, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const levelEnum = pgEnum('level', ['B1', 'B2']);

/**
 * Single row of user settings (section 7). The row id is always 1.
 * practice_days and vlog_day use ISO weekdays: 1 = Monday ... 7 = Sunday.
 */
export const settings = pgTable(
  'settings',
  {
    id: integer('id').primaryKey().default(1),
    level: levelEnum('level').notNull().default('B1'),
    cohostStyle: text('cohost_style').notNull().default('Friendly, curious and encouraging.'),
    hintSilenceMs: integer('hint_silence_ms').notNull().default(3000),
    maxL3Hints: integer('max_l3_hints').notNull().default(5),
    practiceDays: integer('practice_days')
      .array()
      .notNull()
      .default(sql`'{1,2,3,4}'::integer[]`),
    vlogDay: integer('vlog_day').notNull().default(5),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('settings_single_row', sql`${table.id} = 1`),
    check('settings_vlog_day_range', sql`${table.vlogDay} between 1 and 7`),
  ],
);
