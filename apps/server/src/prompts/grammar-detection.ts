import { z } from 'zod';
import { AMERICAN_USAGE_OK } from './style.js';
import type { PromptDefinition } from './types.js';

export const GRAMMAR_DETECTION_VERSION = 3;

export const grammarDetectionSchema = z.object({
  usages: z.array(
    z.object({
      /** Grammar target key from the list. */
      target: z.string(),
      correct: z.boolean(),
      /** The words from the utterance that show the use (max ~10 words). */
      excerpt: z.string(),
    }),
  ),
});
export type GrammarDetection = z.infer<typeof grammarDetectionSchema>;

export interface GrammarDetectionInput {
  targets: { key: string; name: string; detectionHint: string }[];
  /** The partner's question, for context. */
  previousAiMessage: string | null;
  utterance: string;
}

/** Which grammar targets the learner used in one utterance, and whether correctly (T-35). */
export const grammarDetectionPrompt: PromptDefinition<GrammarDetectionInput, GrammarDetection> = {
  id: 'grammar_detection',
  version: GRAMMAR_DETECTION_VERSION,
  tier: 'fast',
  maxTokens: 400,
  outputSchema: grammarDetectionSchema,
  render: ({ targets, previousAiMessage, utterance }) => ({
    system: [
      'You analyse one spoken utterance of an English learner (speech-to-text: ignore punctuation, capitalisation and filler words).',
      'For each grammar target below, find every place where the learner used that structure. For each use, decide if the form is correct.',
      'Only report uses that really appear in the utterance. If a target is not used, do not report it. Use the exact target key.',
      'Informal but correct spoken forms (contractions, "gonna", short answers) count as correct.',
      AMERICAN_USAGE_OK,
      'Grammar targets:',
      ...targets.map((t) => `- key "${t.key}": ${t.name}. ${t.detectionHint}`),
    ].join('\n'),
    messages: [
      {
        role: 'user',
        content: [
          previousAiMessage ? `Partner asked: ${previousAiMessage}` : null,
          `Learner said: ${utterance}`,
        ]
          .filter(Boolean)
          .join('\n'),
      },
    ],
  }),
};
