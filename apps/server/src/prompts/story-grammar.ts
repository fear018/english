import { z } from 'zod';
import type { PromptDefinition } from './types.js';

export const STORY_GRAMMAR_VERSION = 2;

export const storyGrammarOutputSchema = z.object({
  items: z
    .array(z.object({ code: z.string().min(1), s: z.number().int(), w: z.string() }))
    .max(300),
});
export type StoryGrammarOutput = z.infer<typeof storyGrammarOutputSchema>;

export interface StoryGrammarInput {
  title: string;
  sentences: string[];
  items: { code: string; name: string; category: string; level: string }[];
}

/**
 * Maps a reading story to the grammar profile once, ahead of time: which inventory items the
 * story uses and the sentence that shows each one best.
 */
export const storyGrammarPrompt: PromptDefinition<StoryGrammarInput, StoryGrammarOutput> = {
  id: 'story_grammar',
  version: STORY_GRAMMAR_VERSION,
  tier: 'main',
  maxTokens: 20000,
  timeoutMs: 300_000,
  cacheSystem: true,
  outputSchema: storyGrammarOutputSchema,
  render: ({ title, sentences, items }) => ({
    system: [
      'You map a short English story to a grammar inventory (CEFR-J grammar profile), so a learner can see which stories show each grammar point.',
      'Return every inventory item that the story really uses at least once, from the simplest (A1) to the most advanced. For each, give "s": the number of the sentence that shows it most clearly, and "w": the exact words of that sentence that form the structure (copied from the sentence, 1 to 8 words).',
      'Be precise. Before adding an item, check that "w" really is that structure: its form, sentence type and meaning as described. Examples of mistakes to avoid: "I\'m serious" is NOT present progressive (no -ing verb); "Wake me up" is NOT have/let/make + object + infinitive; a noun after "to" is not a to-infinitive. When in doubt, leave the item out.',
      'Contractions and casual spoken forms ("gonna", "I\'m") count as the full form.',
      'Use "code" exactly as listed. Each item at most once.',
      'Return JSON only: {"items":[{"code":"...","s":3,"w":"went off"}]}',
      '',
      'Inventory (code | item | sentence type | level):',
      ...items.map((i) => `${i.code} | ${i.name} | ${i.category} | ${i.level}`),
    ].join('\n'),
    messages: [
      {
        role: 'user',
        content: [`Story: "${title}"`, '', ...sentences.map((s, i) => `${i + 1}. ${s}`)].join('\n'),
      },
    ],
  }),
};
