import { z } from 'zod';
import type { PromptDefinition } from './types.js';

export const STORY_TRANSLATE_VERSION = 1;

export const storyTranslateOutputSchema = z.object({
  sentences: z.array(
    z.object({
      i: z.number().int(),
      ru: z.string().min(1),
      words: z.array(z.object({ w: z.string().min(1), ru: z.string().min(1) })),
      phrases: z.array(z.object({ text: z.string().min(1), ru: z.string().min(1) })),
    }),
  ),
});
export type StoryTranslateOutput = z.infer<typeof storyTranslateOutputSchema>;

export interface StoryTranslateInput {
  title: string;
  /** Numbered sentences of the whole story with the words to translate in each. */
  sentences: { i: number; text: string; words: string[] }[];
}

/**
 * Translates a reading story once, ahead of time, so the reader can show any word or sentence in
 * Russian without calling the model while reading.
 */
export const storyTranslatePrompt: PromptDefinition<StoryTranslateInput, StoryTranslateOutput> = {
  id: 'story_translate',
  version: STORY_TRANSLATE_VERSION,
  tier: 'fast',
  maxTokens: 16000,
  timeoutMs: 240_000,
  outputSchema: storyTranslateOutputSchema,
  render: (input) => ({
    system: [
      'You translate a short English story for a Russian speaker (B1 to C1) who reads it and taps words or sentences they do not know.',
      'For EVERY numbered sentence return:',
      '- ru: a natural Russian translation of the whole sentence, the way a Russian speaker would really say it (not word for word). Keep the tone: casual dialogue stays casual.',
      '- words: for EVERY listed word of that sentence, its Russian meaning in THIS sentence, 1 to 3 words, in the form that fits here ("spotted" → "заметила", a phone "buzzed" → "завибрировал", "lunch" → "обед"). Names: the name in Russian ("Maya" → "Мая"). Grammar words with no meaning of their own here (do/does/did in questions, will, would, have in perfect tenses, to before a verb) get a short hint in brackets, e.g. "(вспом. глагол)", "(частица)". Use "w" exactly as listed.',
      '- phrases: chunks of 2+ words in this sentence whose meaning is not just the sum of the words: phrasal verbs, idioms, set phrases ("figure out" → "разобраться", "keep it down" → "потише", "no way" → "да ладно"). "text" exactly as it appears in the sentence (it may include words in between, like "figure it out"). An empty list when there are none.',
      'Return JSON only: {"sentences":[{"i":1,"ru":"...","words":[{"w":"spotted","ru":"заметила"}],"phrases":[{"text":"...","ru":"..."}]}]} with one entry per sentence, same numbers, all sentences, in order.',
    ].join('\n'),
    messages: [
      {
        role: 'user',
        content: [
          `Story: "${input.title}"`,
          '',
          ...input.sentences.map((s) => `${s.i}. ${s.text}\n   words: ${s.words.join(', ')}`),
        ].join('\n'),
      },
    ],
  }),
};
