import type { HintLevel, Level } from '@engt/shared';
import { z } from 'zod';
import { styleBlock } from './style.js';
import type { PromptDefinition } from './types.js';

export const HINT_VERSION = 4;

export const hintOutputSchema = z.object({
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  text: z.string().min(1),
  /** Unit target ids the hint uses (may be empty). */
  targetIds: z.array(z.string()).default([]),
});
export type HintOutput = z.infer<typeof hintOutputSchema>;

export interface HintInput {
  level: HintLevel;
  learnerLevel: Level;
  lastAiMessage: string;
  /** What the learner has said so far in this turn (may be empty). */
  partialAnswer: string;
  targets: { id: string; label: string }[];
  /** Earlier hints and recent learner utterances: the new hint must be different (R-15). */
  avoid: string[];
}

const LEVEL_INSTRUCTIONS: Record<HintLevel, string> = {
  1: 'Level 1: ONE short idea (1 to 3 words) the learner could talk about, like "by bus" or "morning gym". One idea only, no "or". Not a sentence: no subject, never start with "I".',
  2: 'Level 2: the beginning of a sentence the learner can continue, ending with "...". 4 to 8 words, and it must already contain the idea (a verb or noun), not just "I usually...".',
  3: 'Level 3: one complete, natural sentence the learner could say as an answer. Maximum 20 words.',
};

/** Hint for a learner who is stuck (T-31, R-12, R-15, R-16). One definition renders all levels. */
export const hintPrompt: PromptDefinition<HintInput, HintOutput> = {
  id: 'hint',
  version: HINT_VERSION,
  tier: 'fast',
  maxTokens: 150,
  outputSchema: hintOutputSchema,
  render: (input) => ({
    system: [
      "You help a learner who is stuck in a spoken English conversation. Give one hint for answering the partner's last message.",
      styleBlock(input.learnerLevel),
      'The hint should sound like something a native speaker would actually say in a casual chat, not a textbook sentence.',
      LEVEL_INSTRUCTIONS[input.level],
      input.level === 1
        ? 'The idea must help answer the last message.'
        : 'The hint must answer the last message, written from the learner\'s point of view ("I ...").',
      'Use one of the unit targets if it fits naturally, and list the ids you used in targetIds.',
      input.avoid.length > 0
        ? `Do not repeat or paraphrase these:\n${input.avoid.map((a) => `- ${a}`).join('\n')}`
        : '',
      `Unit targets:\n${input.targets.map((t) => `- ${t.id}: ${t.label}`).join('\n')}`,
    ]
      .filter(Boolean)
      .join('\n'),
    messages: [
      {
        role: 'user',
        content: [
          `Partner's last message: ${input.lastAiMessage}`,
          input.partialAnswer
            ? `Learner said so far: ${input.partialAnswer}`
            : 'Learner has not said anything yet.',
          `Give a level ${input.level} hint.`,
        ].join('\n'),
      },
    ],
  }),
};
