import type { Level } from '@engt/shared';
import { z } from 'zod';
import { styleBlock } from './style.js';
import type { PromptDefinition } from './types.js';

export const WORD_BANK_VERSION = 2;

export const wordBankSchema = z.object({
  phrases: z.array(z.string().min(1)).min(2).max(6),
});
export type WordBank = z.infer<typeof wordBankSchema>;

export interface WordBankInput {
  level: Level;
  question: string;
  /** Unit words not used yet (prefer them when they fit). */
  unitWords: string[];
  /** Phrases already offered in this session (avoid repeating). */
  offered: string[];
}

/**
 * Word bank (vocabulary support): 4 short everyday chunks the learner can use to answer the
 * AI's question, so a small vocabulary does not stop them from talking.
 */
export const wordBankPrompt: PromptDefinition<WordBankInput, WordBank> = {
  id: 'word_bank',
  version: WORD_BANK_VERSION,
  tier: 'fast',
  maxTokens: 150,
  outputSchema: wordBankSchema,
  render: ({ level, question, unitWords, offered }) => ({
    system: [
      'An English learner with a small vocabulary must answer a question out loud. Give exactly 4 short chunks (2 to 4 words each) they could drop into their answer.',
      'Chunks must be everyday spoken English that native speakers really use (adjectives, verb phrases, phrasal verbs, time expressions), varied, and useful for several different answers, e.g. "pretty hectic", "ran some errands", "got a lot done", "kind of tired".',
      'Not full sentences, not questions. Do not start with "I".',
      'If the question already offers options, do not repeat them: give other chunks that help the learner add details, reasons or feelings (e.g. "because of", "the best part was", "totally worth it").',
      unitWords.length > 0
        ? `If one of these unit words fits naturally, include it: ${unitWords.join(', ')}.`
        : '',
      offered.length > 0 ? `Do not repeat: ${offered.slice(-20).join(', ')}.` : '',
      styleBlock(level),
    ]
      .filter(Boolean)
      .join('\n'),
    messages: [{ role: 'user', content: `Question: ${question}` }],
  }),
};
