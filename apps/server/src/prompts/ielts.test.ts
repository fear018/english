import { describe, expect, it } from 'vitest';
import { buildConversationContext } from '../modules/conversation/context.js';
import { unitDetailFixture } from '../modules/conversation/context.test.js';
import { modelStoryPrompt } from './model-story.js';
import { partnerReplyPrompt } from './partner-reply.js';
import { sessionAnalysisPrompt } from './session-analysis.js';
import { formatPromptSnapshot } from './types.js';

const card = {
  title: 'Describe a normal weekday in your life.',
  points: ['what time you get up', 'how you get to work', 'what you do in the evening'],
  closing: 'and explain what you like about your routine.',
};

describe('modelStoryPrompt with a cue card', () => {
  it('renders the expected prompt', () => {
    expect(
      formatPromptSnapshot(modelStoryPrompt, {
        level: 'B1',
        unitTitle: 'My daily routine',
        topic: card.title,
        card,
        grammar: [{ name: 'Present Simple', description: 'Habits.' }],
        vocab: ['commute', 'get up'],
        speaker: 'Jake, a nurse from Denver',
      }),
    ).toMatchSnapshot();
  });
});

describe('partnerReplyPrompt in the discussion part', () => {
  it('renders the expected prompt', () => {
    const context = buildConversationContext({
      unit: unitDetailFixture,
      level: 'B1',
      cohostStyle: 'Warm and upbeat.',
      hitCounts: {},
      recurringErrors: [],
      rollingSummary: null,
      summarizedThroughTurn: -1,
      turns: [{ speaker: 'user', turnIndex: 5, text: 'I get up at seven and take the bus.' }],
      hintsShown: [],
    });
    expect(
      formatPromptSnapshot(partnerReplyPrompt, {
        context,
        topic: card.title,
        discussion: { cardTitle: card.title, questions: unitDetailFixture.discussionQuestions },
      }),
    ).toMatchSnapshot();
  });
});

describe('sessionAnalysisPrompt with criteria', () => {
  it('labels the parts and asks for the IELTS-style estimate', () => {
    const rendered = formatPromptSnapshot(sessionAnalysisPrompt, {
      level: 'B1',
      mode: 'practice',
      unitTitle: 'My daily routine',
      grammarNames: ['Present Simple'],
      turns: [
        { speaker: 'ai', text: 'What time do you get up?', phase: 'warmup' },
        { speaker: 'user', text: 'At seven.', phase: 'warmup' },
        { speaker: 'user', text: 'So my weekday starts early.', phase: 'monologue' },
        { speaker: 'ai', text: 'Why are some people morning people?', phase: 'discussion' },
        { speaker: 'user', text: 'I think it is genes.', phase: 'discussion' },
      ],
      includeCleanedTranscript: false,
      includeCriteria: true,
    });
    expect(rendered).toContain('LEARNER (Part 2 talk): So my weekday starts early.');
    expect(rendered).toMatchSnapshot();
  });
});
