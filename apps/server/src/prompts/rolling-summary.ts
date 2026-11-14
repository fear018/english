import type { PromptDefinition } from './types.js';

export const ROLLING_SUMMARY_VERSION = 1;

export interface RollingSummaryInput {
  previousSummary: string | null;
  /** Turns to fold into the summary, oldest first. */
  turns: { speaker: 'user' | 'ai'; text: string }[];
}

/** Compresses older dialog turns so long sessions stay coherent (T-24). */
export const rollingSummaryPrompt: PromptDefinition<RollingSummaryInput> = {
  id: 'rolling_summary',
  version: ROLLING_SUMMARY_VERSION,
  tier: 'fast',
  maxTokens: 400,
  render: ({ previousSummary, turns }) => ({
    system: [
      'You maintain a running summary of a spoken English practice conversation between a learner and an AI partner.',
      'Write at most 120 words in plain English, third person ("The learner said...").',
      'Keep: facts the learner shared about their life, opinions, plans, names, and every question the AI already asked.',
      'Drop: greetings, filler, grammar corrections.',
      'Output only the updated summary text.',
    ].join('\n'),
    messages: [
      {
        role: 'user',
        content: [
          `Current summary:\n${previousSummary ?? '(none yet)'}`,
          `New turns:\n${turns.map((t) => `${t.speaker === 'user' ? 'Learner' : 'AI'}: ${t.text}`).join('\n')}`,
          'Return the updated summary.',
        ].join('\n\n'),
      },
    ],
  }),
};
