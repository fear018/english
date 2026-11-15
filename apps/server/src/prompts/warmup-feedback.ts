import type { Level } from '@engt/shared';
import { z } from 'zod';
import { SPOKEN_STYLE } from './style.js';
import type { PromptDefinition } from './types.js';

export const WARMUP_FEEDBACK_VERSION = 5;

export const warmupFeedbackSchema = z.object({
  /** True only for real grammar or word-choice errors, or clearly bookish phrasing. */
  needsFix: z.boolean(),
  /** The learner's sentence as a native speaker would casually say it (when needsFix). */
  better: z.string().default(''),
});
export type WarmupFeedback = z.infer<typeof warmupFeedbackSchema>;

export interface WarmupFeedbackInput {
  level: Level;
  grammarNames: string[];
  question: string;
  answer: string;
}

/** Decides if a warm-up answer needs a fix and gives the natural version (T-27). */
export const warmupFeedbackPrompt: PromptDefinition<WarmupFeedbackInput, WarmupFeedback> = {
  id: 'warmup_feedback',
  version: WARMUP_FEEDBACK_VERSION,
  tier: 'fast',
  maxTokens: 150,
  outputSchema: warmupFeedbackSchema,
  render: ({ level, grammarNames, question, answer }) => ({
    system: [
      'You check one spoken answer in an English warm-up drill. The answer comes from speech-to-text: ignore punctuation, capitalisation and filler words.',
      `Learner level: ${level}. Focus grammar: ${grammarNames.join(', ')}.`,
      'needsFix = true ONLY if there is a real grammar or word-choice error, or the phrasing is clearly bookish or unnatural for casual speech.',
      'needsFix = false if a native speaker could say it like that in a casual chat, even if it is short or informal ("not really", "yeah", "gonna", "kind of" are fine). Not answering the question fully is not an error.',
      'If needsFix, better = their own sentence the way a native speaker would casually say it. Keep their meaning and facts, change as little as possible, add nothing new. Otherwise better = "".',
      SPOKEN_STYLE,
    ].join('\n'),
    messages: [{ role: 'user', content: `Question: ${question}\nLearner's answer: ${answer}` }],
  }),
};

const PRAISE = [
  'Nice!',
  'Perfect!',
  'Love that.',
  'Sounds great.',
  'That sounds super natural.',
  'Nice, totally natural.',
];

/** Turns the model's decision into the one-line feedback shown to the learner. */
export function feedbackLine(
  result: WarmupFeedback,
  answer: string,
  index: number,
  normalize: (text: string) => string,
): string {
  const better = result.better.trim().replace(/^["“]|["”]$/g, '');
  if (!result.needsFix || !better || normalize(better) === normalize(answer)) {
    return PRAISE[index % PRAISE.length] ?? 'Nice!';
  }
  return `Better: ${better}`;
}
