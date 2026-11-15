import { describe, expect, it } from 'vitest';
import { buildConversationContext } from '../modules/conversation/context.js';
import { unitDetailFixture } from '../modules/conversation/context.test.js';
import { partnerReplyPrompt, turnsToMessages } from './partner-reply.js';
import { rollingSummaryPrompt } from './rolling-summary.js';
import { formatPromptSnapshot } from './types.js';
import { correctionPrompt } from './correction.js';

const context = buildConversationContext({
  unit: unitDetailFixture,
  level: 'B1',
  cohostStyle: 'Friendly, curious and encouraging.',
  hitCounts: { 'daily-routine:commute:verb': 1 },
  recurringErrors: [
    {
      category: 'third person -s',
      count: 3,
      examples: [{ original: 'she work', corrected: 'she works' }],
    },
  ],
  rollingSummary: 'The learner works as a designer and lives near the city centre.',
  summarizedThroughTurn: 1,
  turns: [
    { speaker: 'ai', turnIndex: 0, text: 'Hi! What do you do?' },
    { speaker: 'user', turnIndex: 1, text: 'I am designer.' },
    { speaker: 'ai', turnIndex: 2, text: 'Cool! How do you usually get to work?' },
    { speaker: 'user', turnIndex: 3, text: 'I commute by metro, it take forty minutes.' },
  ],
  hintsShown: [],
});

describe('partnerReplyPrompt', () => {
  it('renders the expected prompt', () => {
    expect(
      formatPromptSnapshot(partnerReplyPrompt, { context, topic: 'Your morning routine' }),
    ).toMatchSnapshot();
  });

  it('starts with a user message and ends with the learner turn', () => {
    const messages = turnsToMessages(context);
    expect(messages[0]?.role).toBe('user');
    expect(messages.at(-1)).toEqual({
      role: 'user',
      content: 'I commute by metro, it take forty minutes.',
    });
  });

  it('lists questions already asked, including summarized ones (R-04)', () => {
    const { system } = partnerReplyPrompt.render({ context, topic: 't' });
    expect(system).toContain('- What do you do?');
    expect(system).toContain('- How do you usually get to work?');
  });
});

describe('correctionPrompt', () => {
  it('renders the expected prompt', () => {
    expect(
      formatPromptSnapshot(correctionPrompt, {
        level: 'B1',
        question: 'What did you do yesterday?',
        utterance: 'Yesterday I go to the shop and buyed some bread.',
      }),
    ).toMatchSnapshot();
  });
});

describe('rollingSummaryPrompt', () => {
  it('is a fast-tier prompt', () => {
    expect(rollingSummaryPrompt.tier).toBe('fast');
  });
});

describe('partnerReplyPrompt and short answers', () => {
  it('asks for a follow-up with options when the last answer was short', () => {
    const { system } = partnerReplyPrompt.render({ context, topic: 't', shortAnswerWords: 1 });
    expect(system).toContain('very short (1 words)');
    expect(system).toContain('Do NOT change the topic');
  });

  it('does not add the follow-up instruction for normal answers', () => {
    expect(partnerReplyPrompt.render({ context, topic: 't' }).system).not.toContain('very short');
  });
});
