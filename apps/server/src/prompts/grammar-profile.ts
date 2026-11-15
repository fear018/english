import { z } from 'zod';
import { AMERICAN_USAGE_OK } from './style.js';
import type { PromptDefinition } from './types.js';

export const GRAMMAR_PROFILE_VERSION = 3;

export const grammarProfileDetectionSchema = z.object({
  usages: z
    .array(
      z.object({
        code: z.string(),
        correct: z.boolean(),
        /** The learner's words that show the structure (max ~12 words). */
        excerpt: z.string(),
      }),
    )
    .max(80),
});
export type GrammarProfileDetection = z.infer<typeof grammarProfileDetectionSchema>;

export interface GrammarProfileInput {
  items: { code: string; name: string; level: string }[];
  learnerLines: string[];
}

/** Which grammar profile items the learner used in a session, and whether correctly. */
export const grammarProfilePrompt: PromptDefinition<GrammarProfileInput, GrammarProfileDetection> =
  {
    id: 'grammar_profile_detection',
    version: GRAMMAR_PROFILE_VERSION,
    tier: 'main',
    maxTokens: 6000,
    outputSchema: grammarProfileDetectionSchema,
    render: ({ items, learnerLines }) => ({
      system: [
        "You map an English learner's spoken sentences to a grammar inventory (CEFR levels).",
        'The text comes from speech-to-text: ignore punctuation, capitalisation, filler words and false starts.',
        'For each inventory item the learner clearly used, return one entry: code (exactly as listed), correct (true if the form was used correctly), excerpt (their words, max 12).',
        'Report each item at most twice: once for a correct use and once for an incorrect use, if both happened. Skip items that were not used. Do not report items only the partner used.',
        'Informal but correct spoken forms (contractions, "gonna", short answers) count as correct.',
        AMERICAN_USAGE_OK,
        'Inventory (code | item | level):',
        ...items.map((i) => `${i.code} | ${i.name} | ${i.level}`),
      ].join('\n'),
      messages: [
        { role: 'user', content: learnerLines.map((line, i) => `${i + 1}. ${line}`).join('\n') },
      ],
    }),
  };
