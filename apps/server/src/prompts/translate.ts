import { z } from 'zod';
import type { PromptDefinition } from './types.js';

export const TRANSLATE_VERSION = 2;

export const translationSchema = z.object({
  /** Dictionary form in lowercase ("figure out", "kid"). */
  lemma: z.string().min(1),
  /** Meaning in this context, simple English. */
  meaning: z.string().min(1),
  /** Natural Russian translation for this context. */
  ru: z.string().min(1),
});
export type Translation = z.infer<typeof translationSchema>;

export interface TranslateInput {
  text: string;
  context: string;
}

/** In-context translation of a word or phrase for the story reader (fast). */
export const translatePrompt: PromptDefinition<TranslateInput, Translation> = {
  id: 'translate',
  version: TRANSLATE_VERSION,
  tier: 'fast',
  maxTokens: 200,
  outputSchema: translationSchema,
  render: ({ text, context }) => ({
    system: [
      'You help a Russian-speaking learner of American English read a story. Explain the word or phrase they tapped, as it is used in this sentence.',
      'Return JSON:',
      '- lemma: the dictionary form in lowercase. If the tapped word is part of a phrasal verb or a common phrase in this sentence ("figured it out", "ended up"), give the whole phrase ("figure out").',
      '- meaning: its meaning in THIS sentence in simple English, max 12 words.',
      '- ru: how a Russian speaker would naturally say it in THIS situation, not a literal dictionary word (a phone that "buzzed" → "завибрировал", not "зажужжал"). 1 to 4 words; for a phrase, a short natural phrase.',
    ].join('\n'),
    messages: [{ role: 'user', content: `Tapped: "${text}"\nSentence: ${context}` }],
  }),
};
