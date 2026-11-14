import type { Level } from '@engt/shared';
import type { PromptDefinition } from './types.js';

export const WARMUP_FEEDBACK_VERSION = 2;

export interface WarmupFeedbackInput {
  level: Level;
  cohostStyle: string;
  grammarNames: string[];
  question: string;
  answer: string;
}

/** One-line feedback on a warm-up answer: correct, or the corrected version (T-27). */
export const warmupFeedbackPrompt: PromptDefinition<WarmupFeedbackInput> = {
  id: 'warmup_feedback',
  version: WARMUP_FEEDBACK_VERSION,
  tier: 'fast',
  maxTokens: 120,
  render: ({ level, cohostStyle, grammarNames, question, answer }) => ({
    system: [
      'You give quick feedback in a spoken English warm-up drill. The learner answered a question out loud (speech-to-text, so ignore punctuation and capitalisation).',
      `Learner level: ${level}. Focus grammar: ${grammarNames.join(', ')}. Your manner: ${cohostStyle}`,
      'Write exactly one short line (max 20 words):',
      '- If the answer has no grammar or word-choice errors, praise it briefly in a few words (even if it does not fully answer the question).',
      '- Otherwise give their own sentence with only the errors fixed, starting with "Better:". Never change what they said or add new content.',
      'Do not ask a question. Plain text only.',
    ].join('\n'),
    messages: [{ role: 'user', content: `Question: ${question}\nLearner's answer: ${answer}` }],
  }),
};
