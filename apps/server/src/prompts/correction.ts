import type { Level } from '@engt/shared';
import { z } from 'zod';
import { AMERICAN_USAGE_OK, SPOKEN_STYLE } from './style.js';
import type { PromptDefinition } from './types.js';

export const CORRECTION_VERSION = 2;

export const correctionSchema = z.object({
  /** True only for real grammar or word-choice errors, or clearly bookish phrasing. */
  needsFix: z.boolean(),
  /** The whole utterance with the errors fixed, keeping the learner's own words. */
  corrected: z.string().default(''),
  /** The same meaning as a native speaker would casually say it. */
  natural: z.string().default(''),
  /** Up to 2 very short reasons, e.g. "goes, not go: he/she/it + -s". */
  notes: z.array(z.string()).max(3).default([]),
});
export type CorrectionResult = z.infer<typeof correctionSchema>;

export interface CorrectionInput {
  level: Level;
  /** What the partner asked (context only). */
  question: string | null;
  utterance: string;
}

/** Checks one spoken utterance and gives versions to repeat aloud ("fix and repeat"). */
export const correctionPrompt: PromptDefinition<CorrectionInput, CorrectionResult> = {
  id: 'correction',
  version: CORRECTION_VERSION,
  tier: 'fast',
  maxTokens: 400,
  outputSchema: correctionSchema,
  render: ({ level, question, utterance }) => ({
    system: [
      `You check one thing a ${level} English learner said out loud. It comes from speech-to-text: ignore punctuation, capitalisation, filler words (um, uh) and false starts.`,
      'needsFix = true ONLY for real grammar or word-choice errors, or phrasing that is clearly bookish or unnatural in casual speech.',
      'needsFix = false if a native speaker could say it like that in a casual chat, even if short or informal ("yeah", "gonna", "kind of" are fine).',
      'If needsFix:',
      '- corrected: the WHOLE utterance with only the errors fixed, keeping their words, facts and order (drop fillers and false starts). The learner will repeat it aloud, so keep it speakable.',
      "- natural: the same meaning the way a native speaker would casually say it (can be rephrased, at the learner's level).",
      '- notes: 1 or 2 very short reasons a learner understands, e.g. "goes, not go: he/she/it + -s".',
      'If not needsFix: corrected = "", natural = "", notes = [].',
      SPOKEN_STYLE,
      AMERICAN_USAGE_OK,
    ].join('\n'),
    messages: [
      {
        role: 'user',
        content: [question ? `Partner asked: ${question}` : null, `Learner said: ${utterance}`]
          .filter(Boolean)
          .join('\n'),
      },
    ],
  }),
};
