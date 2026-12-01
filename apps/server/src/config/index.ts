import { existsSync } from 'node:fs';
import type { z } from 'zod';
import { envSchema, type Env } from './schema.js';

export interface AppConfig {
  env: Env['NODE_ENV'];
  server: { host: string; port: number; logLevel: Env['LOG_LEVEL'] };
  databaseUrl: string;
  /** Absolute or repo-relative directory of the built web app, if the server should serve it. */
  webDir: string | undefined;
  llm: {
    /** Needed only by the content scripts; the app itself never calls the model. */
    anthropicApiKey: string | undefined;
    modelFast: string;
    modelMain: string;
  };
}

export class ConfigError extends Error {
  constructor(readonly issues: string[]) {
    super(`Invalid configuration:\n${issues.map((issue) => `  - ${issue}`).join('\n')}`);
    this.name = 'ConfigError';
  }
}

function formatIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const key = issue.path.map(String).join('.') || '(root)';
    return `${key}: ${issue.message}`;
  });
}

/** Validates raw environment variables and maps them to a typed config. Throws ConfigError. */
export function loadConfig(source: Record<string, string | undefined> = process.env): AppConfig {
  // CLAUDE_API_KEY is accepted as an alias for ANTHROPIC_API_KEY.
  const withAliases = {
    ...source,
    ANTHROPIC_API_KEY: source.ANTHROPIC_API_KEY?.trim() || source.CLAUDE_API_KEY,
  };
  const parsed = envSchema.safeParse(withAliases);
  if (!parsed.success) {
    throw new ConfigError(formatIssues(parsed.error));
  }
  const e = parsed.data;
  return {
    env: e.NODE_ENV,
    server: { host: e.HOST, port: e.PORT, logLevel: e.LOG_LEVEL },
    databaseUrl: e.DATABASE_URL,
    webDir: e.WEB_DIR,
    llm: {
      anthropicApiKey: e.ANTHROPIC_API_KEY,
      modelFast: e.LLM_MODEL_FAST,
      modelMain: e.LLM_MODEL_MAIN,
    },
  };
}

/** Loads the first existing .env file into process.env (already set variables win). */
export function loadEnvFile(paths: string[]): string | undefined {
  for (const path of paths) {
    if (existsSync(path)) {
      process.loadEnvFile(path);
      return path;
    }
  }
  return undefined;
}
