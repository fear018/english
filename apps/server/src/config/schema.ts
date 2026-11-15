import { z } from 'zod';

const booleanFromEnv = z
  .enum(['true', 'false', '1', '0'])
  .default('false')
  .transform((value) => value === 'true' || value === '1');

const optionalString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value === '' ? undefined : value));

const ms = (defaultValue: number) => z.coerce.number().int().nonnegative().default(defaultValue);
const count = (defaultValue: number) => z.coerce.number().int().nonnegative().default(defaultValue);
const ratio = (defaultValue: number) => z.coerce.number().min(0).max(1).default(defaultValue);

/** Raw environment schema. Threshold defaults follow section 8 of docs/PLAN.md. */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().default('127.0.0.1'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),

    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    MEDIA_DIR: z.string().min(1).default('./media'),

    MOCK_PROVIDERS: booleanFromEnv,
    ANTHROPIC_API_KEY: optionalString,
    DEEPGRAM_API_KEY: optionalString,
    LLM_MODEL_FAST: z.string().min(1).default('claude-haiku-5-5'),
    LLM_MODEL_MAIN: z.string().min(1).default('claude-sonnet-5-5'),
    STT_MODEL: z.string().min(1).default('nova-3'),

    TURN_END_SILENCE_MS: ms(1200),
    VAD_PREROLL_MS: ms(300),
    VAD_TAIL_MS: ms(1500),

    HINT_SILENCE_MS: ms(3000),
    MAX_L3_HINTS: count(5),
    HINT_REJECT_SIMILARITY: ratio(0.7),
    HINT_L3_USED_SIMILARITY: ratio(0.6),
    HINT_L3_PARTIAL_SIMILARITY: ratio(0.3),

    FADING_REDUCED_L3_CAP: count(2),
    FADING_REDUCED_LOOKBACK_SESSIONS: count(2),
    FADING_REDUCED_MAX_L3_PER_SESSION: count(1),
    FADING_MANUAL_ONLY_LOOKBACK_SESSIONS: count(3),

    UNIT_GRAMMAR_CORRECT_MIN: count(5),
    UNIT_VOCAB_COVERAGE_MIN: ratio(0.7),
    UNIT_PRACTICE_SESSIONS_MIN: count(3),

    SHORT_ANSWER_WORDS: count(8),
    ANSWER_GOAL_WORDS: count(15),

    MONOLOGUE_PREP_SECONDS: count(60),
    MONOLOGUE_SPEAK_SECONDS: count(120),
    MONOLOGUE_MIN_SECONDS: count(45),
    MONOLOGUE_NUDGE_MS: ms(6000),
    STORY_PREP_SECONDS: count(30),

    VLOG_PAUSE_MS: ms(2500),
    VLOG_OVERLAY_MAX_WORDS: count(8),
  })
  .superRefine((env, ctx) => {
    if (!env.MOCK_PROVIDERS) {
      for (const key of ['ANTHROPIC_API_KEY', 'DEEPGRAM_API_KEY'] as const) {
        if (!env[key]) {
          ctx.addIssue({
            code: 'custom',
            path: [key],
            message: 'Required unless MOCK_PROVIDERS=true',
          });
        }
      }
    }
    if (env.VAD_TAIL_MS <= env.TURN_END_SILENCE_MS) {
      ctx.addIssue({
        code: 'custom',
        path: ['VAD_TAIL_MS'],
        message: `Must be greater than TURN_END_SILENCE_MS (${env.TURN_END_SILENCE_MS}), see R-07`,
      });
    }
    if (env.HINT_L3_PARTIAL_SIMILARITY > env.HINT_L3_USED_SIMILARITY) {
      ctx.addIssue({
        code: 'custom',
        path: ['HINT_L3_PARTIAL_SIMILARITY'],
        message: 'Must not be greater than HINT_L3_USED_SIMILARITY',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;
