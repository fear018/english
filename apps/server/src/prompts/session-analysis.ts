import type { Level } from '@engt/shared';
import { z } from 'zod';
import { AMERICAN_USAGE_OK, SPOKEN_STYLE } from './style.js';
import type { PromptDefinition } from './types.js';

export const SESSION_ANALYSIS_VERSION = 4;

export const ERROR_CATEGORIES = [
  'verb tense',
  'verb form',
  'third person -s',
  'articles',
  'prepositions',
  'word order',
  'word choice',
  'plurals',
  'missing word',
  'extra word',
  'question form',
  'other',
] as const;

const criterionSchema = z.object({
  band: z.number().min(0).max(9),
  comment: z.string().min(1),
});

export const criteriaSchema = z.object({
  fluency: criterionSchema,
  lexical: criterionSchema,
  grammar: criterionSchema,
  tips: z.array(z.string().min(1)).max(4),
});

export const sessionAnalysisSchema = z.object({
  errors: z
    .array(
      z.object({
        original: z.string().min(1),
        corrected: z.string().min(1),
        explanation: z.string().min(1),
        category: z.string().min(1),
      }),
    )
    .max(40),
  rewrites: z.array(z.object({ original: z.string().min(1), natural: z.string().min(1) })).max(5),
  newVocab: z
    .array(
      z.object({ word: z.string().min(1), meaning: z.string().min(1), example: z.string().min(1) }),
    )
    .max(10),
  /** Only for vlog recordings (T-48). */
  cleanedTranscript: z.string().optional(),
  /** IELTS-style estimate (practice sessions only). */
  criteria: criteriaSchema.optional(),
});
export type SessionAnalysisOutput = z.infer<typeof sessionAnalysisSchema>;

export interface SessionAnalysisInput {
  level: Level;
  mode: 'practice' | 'vlog_prep' | 'vlog_record';
  unitTitle: string;
  grammarNames: string[];
  /** Learner utterances in order; AI turns are context only. */
  turns: { speaker: 'user' | 'ai'; text: string; phase?: string | null }[];
  includeCleanedTranscript: boolean;
  /** Practice sessions: add the IELTS-style criteria estimate. */
  includeCriteria: boolean;
}

function turnLabel(turn: SessionAnalysisInput['turns'][number]): string {
  if (turn.speaker === 'ai') return 'AI';
  if (turn.phase === 'warmup') return 'LEARNER (Part 1)';
  if (turn.phase === 'monologue' || turn.phase === 'cue_card') return 'LEARNER (Part 2 talk)';
  if (turn.phase === 'discussion') return 'LEARNER (Part 3)';
  return 'LEARNER';
}

/** Post-session analysis with LLM_MODEL_MAIN (T-36, T-48). */
export const sessionAnalysisPrompt: PromptDefinition<SessionAnalysisInput, SessionAnalysisOutput> =
  {
    id: 'session_analysis',
    version: SESSION_ANALYSIS_VERSION,
    tier: 'main',
    maxTokens: 12000,
    outputSchema: sessionAnalysisSchema,
    render: (input) => ({
      system: [
        `You are an experienced English teacher reviewing a ${input.level} learner's speaking session (${input.mode === 'vlog_record' ? 'a recorded vlog monologue' : 'a conversation with an AI partner'}).`,
        `Unit: ${input.unitTitle}. Grammar focus: ${input.grammarNames.join(', ')}.`,
        "The learner's speech was transcribed by speech-to-text: ignore punctuation, capitalisation, filler words (um, uh) and false starts. Never report transcription artefacts as errors.",
        'The goal is natural spoken English, not textbook English. Style reference for corrections and rewrites:',
        SPOKEN_STYLE,
        AMERICAN_USAGE_OK,
        '',
        'Return:',
        "- errors: real grammar and word-choice errors in the LEARNER lines only. original = the learner's words (short excerpt), corrected = the same excerpt fixed, explanation = one short sentence in simple English, category = one of: " +
          ERROR_CATEGORIES.join(', ') +
          '. One entry per distinct error; skip tiny slips that do not matter.',
        "- rewrites: up to 5 learner sentences that were correct but sound bookish, translated or stiff; give the version a native speaker would casually say in conversation (American English), at the learner's level. These are the most valuable part, choose them carefully.",
        '- Informal but correct spoken forms (contractions, "gonna", "wanna", "kind of", starting with "So" or "And") are NOT errors.',
        '- newVocab: up to 8 useful everyday words, phrasal verbs or chunks (B1–B2) native speakers really use, that the learner could have used in this conversation, with a short meaning and a natural spoken example tied to what they said.',
        input.includeCleanedTranscript
          ? "- cleanedTranscript: the learner's full monologue with errors corrected and fillers removed, keeping their own words, casual voice and order (it must still sound spoken, not written). Split into paragraphs."
          : '',
        input.includeCriteria
          ? [
              '- criteria: an ESTIMATE in the style of the IELTS Speaking band descriptors, from the LEARNER lines only (the session has Part 1 short answers, a Part 2 talk and a Part 3 discussion). Pronunciation is not rated (only a transcript is available). For each of fluency (fluency and coherence: speaking at length, few long pauses or self-corrections, linking ideas with simple connectors like "so", "because", "and then"), lexical (lexical resource: range, natural chunks and phrasal verbs, paraphrasing when a word is missing) and grammar (grammatical range and accuracy: mix of simple and complex sentences, how many errors and whether they block meaning) give band (a number from 3 to 9 in steps of 0.5) and comment (one short, honest sentence in simple English). Natural casual American forms are good, not a weakness. Rate fairly: most B1 learners are around 4.5 to 5.5, B2 around 5.5 to 6.5.',
              '- tips: 2 or 3 concrete things to do next session to move up a band (e.g. "In Part 2, add one small story with when and who.").',
            ].join('\n')
          : '',
      ]
        .filter((line) => line !== '')
        .join('\n'),
      messages: [
        {
          role: 'user',
          content: input.turns.map((t) => `${turnLabel(t)}: ${t.text}`).join('\n'),
        },
      ],
    }),
  };
