import { z } from 'zod';

const optionalString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value === '' ? undefined : value));

/** Environment of the content scripts (stories:generate, stories:translate, stories:grammar). */
export const envSchema = z.object({
  ANTHROPIC_API_KEY: optionalString,
  LLM_MODEL_FAST: z.string().min(1).default('claude-haiku-5-5'),
  LLM_MODEL_MAIN: z.string().min(1).default('claude-sonnet-5-5'),
});

export type Env = z.infer<typeof envSchema>;
