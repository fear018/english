import { existsSync } from 'node:fs';
import type { z } from 'zod';
import { envSchema, type Env } from './schema.js';

export interface AppConfig {
  env: Env['NODE_ENV'];
  server: { host: string; port: number; logLevel: Env['LOG_LEVEL'] };
  databaseUrl: string;
  mediaDir: string;
  providers: {
    mock: boolean;
    anthropicApiKey: string | undefined;
    deepgramApiKey: string | undefined;
    llmModelFast: string;
    llmModelMain: string;
    sttModel: string;
  };
  thresholds: {
    turnEndSilenceMs: number;
    vadPrerollMs: number;
    vadTailMs: number;
    hintSilenceMs: number;
    maxL3Hints: number;
    hintRejectSimilarity: number;
    hintL3UsedSimilarity: number;
    hintL3PartialSimilarity: number;
    fadingReducedL3Cap: number;
    fadingReducedLookbackSessions: number;
    fadingReducedMaxL3PerSession: number;
    fadingManualOnlyLookbackSessions: number;
    unitGrammarCorrectMin: number;
    unitVocabCoverageMin: number;
    unitPracticeSessionsMin: number;
    vlogPauseMs: number;
    vlogOverlayMaxWords: number;
    /** Answers shorter than this get a follow-up instead of a new topic. */
    shortAnswerWords: number;
    /** Target words per answer shown live. */
    answerGoalWords: number;
    /** Part 2 (cue card): preparation and speaking time, earliest auto-end, silence before a nudge. */
    monologuePrepSeconds: number;
    monologueSpeakSeconds: number;
    monologueMinSeconds: number;
    monologueNudgeMs: number;
    /** Story retelling: time to look at the main points before talking. */
    storyPrepSeconds: number;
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
    mediaDir: e.MEDIA_DIR,
    providers: {
      mock: e.MOCK_PROVIDERS,
      anthropicApiKey: e.ANTHROPIC_API_KEY,
      deepgramApiKey: e.DEEPGRAM_API_KEY,
      llmModelFast: e.LLM_MODEL_FAST,
      llmModelMain: e.LLM_MODEL_MAIN,
      sttModel: e.STT_MODEL,
    },
    thresholds: {
      turnEndSilenceMs: e.TURN_END_SILENCE_MS,
      vadPrerollMs: e.VAD_PREROLL_MS,
      vadTailMs: e.VAD_TAIL_MS,
      hintSilenceMs: e.HINT_SILENCE_MS,
      maxL3Hints: e.MAX_L3_HINTS,
      hintRejectSimilarity: e.HINT_REJECT_SIMILARITY,
      hintL3UsedSimilarity: e.HINT_L3_USED_SIMILARITY,
      hintL3PartialSimilarity: e.HINT_L3_PARTIAL_SIMILARITY,
      fadingReducedL3Cap: e.FADING_REDUCED_L3_CAP,
      fadingReducedLookbackSessions: e.FADING_REDUCED_LOOKBACK_SESSIONS,
      fadingReducedMaxL3PerSession: e.FADING_REDUCED_MAX_L3_PER_SESSION,
      fadingManualOnlyLookbackSessions: e.FADING_MANUAL_ONLY_LOOKBACK_SESSIONS,
      unitGrammarCorrectMin: e.UNIT_GRAMMAR_CORRECT_MIN,
      unitVocabCoverageMin: e.UNIT_VOCAB_COVERAGE_MIN,
      unitPracticeSessionsMin: e.UNIT_PRACTICE_SESSIONS_MIN,
      vlogPauseMs: e.VLOG_PAUSE_MS,
      vlogOverlayMaxWords: e.VLOG_OVERLAY_MAX_WORDS,
      shortAnswerWords: e.SHORT_ANSWER_WORDS,
      answerGoalWords: e.ANSWER_GOAL_WORDS,
      monologuePrepSeconds: e.MONOLOGUE_PREP_SECONDS,
      monologueSpeakSeconds: e.MONOLOGUE_SPEAK_SECONDS,
      monologueMinSeconds: e.MONOLOGUE_MIN_SECONDS,
      monologueNudgeMs: e.MONOLOGUE_NUDGE_MS,
      storyPrepSeconds: e.STORY_PREP_SECONDS,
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
