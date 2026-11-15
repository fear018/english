import { vlogOutlineSchema, type Level, type VlogOutline } from '@engt/shared';
import { z } from 'zod';
import type { LlmMessage } from '../providers/llm/index.js';
import { styleBlock } from './style.js';
import type { PromptDefinition } from './types.js';

export const VLOG_PREP_VERSION = 2;
export const VLOG_OUTLINE_VERSION = 2;
export const ARC_CLASSIFY_VERSION = 1;

export interface VlogPrepInput {
  level: Level;
  cohostStyle: string;
  vlogTheme: string;
  unitTitle: string;
  grammarNames: string[];
  /** Conversation so far (AI questions and learner answers). */
  turns: { speaker: 'user' | 'ai'; text: string }[];
  questionsLeft: number;
}

/** Vlog prep (T-43): short reaction + one new question to collect material. */
export const vlogPrepPrompt: PromptDefinition<VlogPrepInput> = {
  id: 'vlog_prep',
  version: VLOG_PREP_VERSION,
  tier: 'fast',
  maxTokens: 120,
  render: (input) => {
    const messages: LlmMessage[] = input.turns.map((t) => ({
      role: t.speaker === 'ai' ? 'assistant' : 'user',
      content: t.text,
    }));
    if (messages[0]?.role !== 'user') messages.unshift({ role: 'user', content: '(Prep starts.)' });
    return {
      system: [
        `You help a ${input.level} English learner prepare a short personal vlog. Theme: ${input.vlogTheme} (unit: ${input.unitTitle}).`,
        `Your manner: ${input.cohostStyle}`,
        'Ask questions that collect concrete material for the vlog: real events, details, feelings. Prefer questions that invite the unit grammar: ' +
          input.grammarNames.join(', ') +
          '.',
        'Reply with at most one very short, natural reaction (max 8 words) and then exactly one new question, asked the way a curious friend would ask. Plain text only.',
        styleBlock(input.level),
        `Questions left after this one: ${input.questionsLeft}.`,
      ].join('\n'),
      messages,
    };
  },
};

export interface VlogOutlineInput {
  level: Level;
  vlogTheme: string;
  grammar: { name: string; description: string }[];
  vocab: string[];
  /** Learner answers from the prep dialog, with the questions. */
  turns: { speaker: 'user' | 'ai'; text: string }[];
}

/** Outline from prep answers (T-44). */
export const vlogOutlinePrompt: PromptDefinition<VlogOutlineInput, VlogOutline> = {
  id: 'vlog_outline',
  version: VLOG_OUTLINE_VERSION,
  tier: 'main',
  maxTokens: 2000,
  outputSchema: vlogOutlineSchema,
  render: (input) => ({
    system: [
      `You turn a ${input.level} learner's prep answers into an outline for a 3–5 minute personal vlog. Theme: ${input.vlogTheme}.`,
      'Return JSON with:',
      '- opening: one sentence the learner can say to start (greeting + what the vlog is about).',
      '- points: 3 or 4 points in story order, built only from what the learner said. Each point: text (a short reminder, max 10 words) and phrases (1 or 2 useful sentences or chunks the learner can say, using the unit grammar and words).',
      '- closing: one sentence to finish (a reflection and a goodbye).',
      `Unit grammar: ${input.grammar.map((g) => `${g.name} (${g.description})`).join('; ')}.`,
      `Unit words to use where natural: ${input.vocab.join(', ')}.`,
      'Keep the learner\'s own facts. Write it the way people really talk in a casual YouTube vlog ("Hey guys, so today...", "Okay, so here\'s the thing..."), not like an essay.',
      styleBlock(input.level),
    ].join('\n'),
    messages: [
      {
        role: 'user',
        content: input.turns
          .map((t) => `${t.speaker === 'user' ? 'LEARNER' : 'QUESTION'}: ${t.text}`)
          .join('\n'),
      },
    ],
  }),
};

export const arcClassifySchema = z.object({
  /** Index of the story arc item the utterance belongs to, or -1 if none. */
  index: z.number().int().min(-1),
});

export interface ArcClassifyInput {
  items: { index: number; text: string }[];
  utterance: string;
}

/** Fallback when similarity cannot tell which outline point the learner is on (T-46). */
export const arcClassifyPrompt: PromptDefinition<
  ArcClassifyInput,
  z.infer<typeof arcClassifySchema>
> = {
  id: 'arc_classify',
  version: ARC_CLASSIFY_VERSION,
  tier: 'fast',
  maxTokens: 50,
  outputSchema: arcClassifySchema,
  render: ({ items, utterance }) => ({
    system: [
      'A learner is recording a vlog following an outline. Decide which outline item the spoken sentence belongs to.',
      'Answer with the item index, or -1 if it matches none.',
      ...items.map((i) => `${i.index}: ${i.text}`),
    ].join('\n'),
    messages: [{ role: 'user', content: utterance }],
  }),
};
