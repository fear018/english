import { modelStoryLlmSchema, type CueCard, type Level, type ModelStory } from '@engt/shared';
import { styleBlock } from './style.js';
import type { PromptDefinition } from './types.js';

export const MODEL_STORY_VERSION = 4;

export interface ModelStoryInput {
  level: Level;
  unitTitle: string;
  topic: string;
  grammar: { name: string; description: string }[];
  vocab: string[];
  /** Who tells the story (picked by the app for variety). */
  speaker: string;
  /** The session's Part 2 cue card: the monologue is a model answer to it. */
  card: CueCard | null;
}

function cardText(card: CueCard): string {
  return [card.title, 'You should say:', ...card.points.map((p) => `- ${p}`), card.closing].join(
    '\n',
  );
}

/**
 * Pre-session "master class": a model spoken answer on the session topic and a model dialogue,
 * so a learner with a small vocabulary sees how to build a longer answer before speaking.
 */
export const modelStoryPrompt: PromptDefinition<ModelStoryInput, ModelStory> = {
  id: 'model_story',
  version: MODEL_STORY_VERSION,
  tier: 'main',
  maxTokens: 6000,
  outputSchema: modelStoryLlmSchema,
  render: (input) => ({
    system: [
      'You write short reading material for an English learner before a speaking session. The learner has a small vocabulary and finds it hard to say more than a few words. The material must show, by example, how a real person talks about the topic at length using simple words.',
      styleBlock(input.level),
      '',
      'Return JSON with:',
      '- title: a short catchy title.',
      input.card
        ? '- question: exactly the cue card title.'
        : '- question: the topic as one casual question a friend would ask.',
      `- speaker: exactly "${input.speaker}". Tell the story from this person's everyday life.`,
      `- monologue: their spoken answer, 10 to 14 sentences (about 150 to 220 words, 1.5 to 2 minutes of speech), split into sentences.${input.card ? ' It is a model answer to the cue card (like IELTS Speaking Part 2, but in natural everyday American English, not memorized exam phrases): cover every point of the card in order, then the closing task.' : ''} Label each sentence with its role: opening (answers the question directly), detail (what, when, where, who), reason (why), example (a small concrete moment or story), feeling (how it felt, opinion), wrap_up (a short ending). Use every role at least once, roughly in that order, and come back to details and examples more than once. Keep sentences short and spoken (contractions, chunks, a few natural fillers).`,
      input.card
        ? "- dialogue: 8 to 10 lines of two friends discussing broader questions around the card topic (why people do this, how it was in the past, what's better), like a relaxed IELTS Part 3. Show how B gives an opinion, a reason and an example, and sometimes asks A back."
        : '- dialogue: 8 to 10 lines of two friends (A asks, B answers and A follows up) on the same topic. Show short reactions, follow-up questions and how B builds longer answers with details and reasons.',
      '- tips: 3 or 4 short tips on how the answer is built that the learner can copy (e.g. "Answer first, then add when and with who.").',
      '- chunks: 8 to 10 useful everyday chunks that appear in the texts, each with a short meaning in simple English and a natural Russian translation (ru).',
      `Use the unit grammar naturally and often: ${input.grammar.map((g) => `${g.name} (${g.description})`).join('; ')}.`,
      `Use several of these unit words: ${input.vocab.join(', ')}.`,
    ].join('\n'),
    messages: [
      {
        role: 'user',
        content: input.card
          ? `Unit: ${input.unitTitle}\nCue card:\n${cardText(input.card)}`
          : `Unit: ${input.unitTitle}\nTopic: ${input.topic}`,
      },
    ],
  }),
};
