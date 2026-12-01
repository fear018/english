import { z } from 'zod';

const optionalString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value === '' ? undefined : value));

/** Raw environment schema. */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /** Built web app to serve from the API server (Docker); unset in development (Vite serves it). */
  WEB_DIR: optionalString,

  /** Only for the content scripts (stories:generate, stories:translate, stories:grammar). */
  ANTHROPIC_API_KEY: optionalString,
  LLM_MODEL_FAST: z.string().min(1).default('claude-haiku-5-5'),
  LLM_MODEL_MAIN: z.string().min(1).default('claude-sonnet-5-5'),
});

export type Env = z.infer<typeof envSchema>;
