import { STORY_LEVELS, type StoryLevel } from '@engt/shared';
import { z } from 'zod';
import { SPOKEN_STYLE, styleBlock } from './style.js';
import type { PromptDefinition } from './types.js';

export const STORY_VERSION = 2;
export const STORY_EDIT_VERSION = 2;

/** Recurring characters, so the stories read like a light series. */
export const STORY_CAST = [
  'Maya (28), a UX designer in Austin, curious, a bit chaotic, always running late',
  'Leo (30), her roommate, an ER nurse who works night shifts and loves cooking',
  "Sam (21), Maya's younger brother, a college student who is always broke",
  "Priya (32), Maya's coworker and close friend, very organized, into hiking",
  'Mr. Daniels (70), their retired neighbor, a former high school teacher with a dog named Biscuit',
].join('; ');

const glossEntry = z.object({
  text: z.string().min(1),
  lemma: z.string().min(1),
  meaning: z.string().min(1),
  ru: z.string().min(1),
});

export const storyDraftSchema = z.object({
  title: z.string().min(1),
  summary: z.string().min(1),
  paragraphs: z.array(z.string().min(1)).min(4).max(20),
  glossary: z.array(glossEntry).max(60),
  retell_points: z.array(z.string().min(1)).min(3).max(5),
  questions: z.array(z.string().min(1)).min(2).max(4),
});
export type StoryDraft = z.infer<typeof storyDraftSchema>;

export interface StoryInput {
  level: StoryLevel;
  /** Topic area: the unit title and its conversation topics. */
  unitTitle: string;
  topics: string[];
  /** Oxford words to use where they fit naturally. */
  candidates: string[];
  /** Titles of earlier stories (avoid repeating plots). */
  earlierTitles: string[];
}

function levelLines(level: StoryLevel): string {
  const base = styleBlock(STORY_LEVELS.indexOf(level) <= 1 ? 'B1' : 'B2');
  const extra: Record<StoryLevel, string> = {
    A2: 'Target reader: A2. Very short sentences, the most common words, simple past and present.',
    B1: 'Target reader: B1. Clear sentences, everyday words, common phrasal verbs.',
    B2: 'Target reader: B2. Natural mix of short and longer sentences, more phrasal verbs and idioms people really use.',
    C1: 'Target reader: C1. Rich but still natural, spoken-style vocabulary; no literary or academic language.',
  };
  return `${base}\n${extra[level]}`;
}

/** Writes one graded reading story that uses Oxford 5000 words in natural contexts. */
export const storyPrompt: PromptDefinition<StoryInput, StoryDraft> = {
  id: 'story',
  version: STORY_VERSION,
  tier: 'main',
  maxTokens: 8000,
  outputSchema: storyDraftSchema,
  render: (input) => ({
    system: [
      'You write short graded stories for an adult learning to SPEAK natural American English. The learner reads the story, taps unknown words for a translation, then retells it out loud.',
      levelLines(input.level),
      '',
      'What makes a good story here:',
      '- A real little plot from everyday life: a situation, a small problem or surprise, what people do about it, and an ending that makes sense. It should be a bit funny or warm, never random.',
      '- Every sentence must be something a real American would actually say or write. No odd, made-up or "textbook" sentences, no sentences that exist only to show off a word. Read each one and ask: would a real person say this? If not, rewrite it.',
      '- Avoid "word showcase" sentences, the typical sign of a forced word: a short comment that just labels what happened ("It was a simple instruction.", "It was a small celebration, but it felt powerful.", "She felt a sudden panic."), stiff self-descriptions ("I lack discipline"), or a fancy word where people use a plain one. Show it with action and dialogue instead.',
      '- Lots of natural dialogue (about half the text), short narration in past simple. People talk like real friends: contractions, reactions, phrasal verbs, a little humor.',
      '- 450 to 600 words, 6 to 10 short paragraphs.',
      `- Characters (use 2 or 3 of them, stay consistent with these descriptions): ${STORY_CAST}.`,
      '',
      'Words: use as many of the candidate words below as fit NATURALLY into this story (aim for 25 to 35). Never force a word: if it does not fit, skip it. Do not stack several rare words in one sentence. Inflected forms are fine (went, kids, cheaper).',
      '',
      'Return JSON:',
      '- title: short and catchy.',
      '- summary: 1 or 2 sentences.',
      '- paragraphs: the story text, one string per paragraph.',
      '- glossary: one entry for each candidate word you used: text = the word or phrase exactly as it first appears in the story, lemma = dictionary form in lowercase, meaning = its meaning in THIS sentence in simple English (max 12 words), ru = a natural Russian translation for this context (1 to 4 words).',
      '- retell_points: 3 to 5 key moments of the plot in order, each a short phrase (they help the learner retell the story).',
      '- questions: 3 easy discussion questions that connect the story to the learner\'s own life and opinions ("Have you ever…?", "What would you do if…?").',
    ].join('\n'),
    messages: [
      {
        role: 'user',
        content: [
          `Topic area: ${input.unitTitle} (${input.topics.join('; ')}).`,
          `Candidate words: ${input.candidates.join(', ')}`,
          input.earlierTitles.length > 0
            ? `Earlier stories (write a different plot): ${input.earlierTitles.join('; ')}`
            : '',
        ]
          .filter(Boolean)
          .join('\n'),
      },
    ],
  }),
};

export const storyEditSchema = z.object({
  paragraphs: z.array(z.string().min(1)).min(4).max(20),
  changes: z.array(z.object({ before: z.string(), after: z.string(), reason: z.string() })),
});
export type StoryEdit = z.infer<typeof storyEditSchema>;

export interface StoryEditInput {
  level: StoryLevel;
  title: string;
  paragraphs: string[];
  /** Target words: keep them where they sound natural. */
  words: string[];
}

/** Second pass: a picky American editor fixes anything unnatural, odd or illogical. */
export const storyEditPrompt: PromptDefinition<StoryEditInput, StoryEdit> = {
  id: 'story_edit',
  version: STORY_EDIT_VERSION,
  tier: 'main',
  maxTokens: 8000,
  outputSchema: storyEditSchema,
  render: (input) => ({
    system: [
      `You are a picky American editor. You edit a short graded story (${input.level}) for adults learning natural spoken American English.`,
      SPOKEN_STYLE,
      '',
      'Read every sentence and fix it if it is:',
      '- something people would not really say (stiff, odd, translated, too "textbook"), or a word forced in where it does not belong;',
      '- a "word showcase" sentence: a short comment that only labels what happened to squeeze a word in ("It was a simple instruction.", "It was a small celebration, but it felt powerful.", "in a sudden panic"), a stiff self-description ("I lack discipline" → "I just have zero discipline"), or a fancy word where a person would use a plain one. Rewrite it the way a person would say it, or cut it if the story works without it;',
      '- illogical, confusing, or does not follow from what happened before;',
      '- formal, written or British (whom, shall, "in order to" everywhere, flat, holiday, brilliant…);',
      '- a grammar or punctuation mistake.',
      'Make the smallest change that fixes it. Keep the plot, characters, length and level. Keep the target words where they sound natural; drop one only if it cannot sound natural. Do not add new rare words.',
      'Return JSON: paragraphs (the full edited text, one string per paragraph) and changes (each change: before, after, reason in a few words). If a paragraph is fine, return it unchanged.',
    ].join('\n'),
    messages: [
      {
        role: 'user',
        content: `Title: ${input.title}\nTarget words: ${input.words.join(', ')}\n\n${input.paragraphs.join('\n\n')}`,
      },
    ],
  }),
};
