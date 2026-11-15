import { describe, expect, it } from 'vitest';
import { buildConversationContext } from '../modules/conversation/context.js';
import { unitDetailFixture } from '../modules/conversation/context.test.js';
import { partnerReplyPrompt, turnsToMessages } from './partner-reply.js';
import { rollingSummaryPrompt } from './rolling-summary.js';
import { formatPromptSnapshot } from './types.js';
import { feedbackLine, warmupFeedbackPrompt } from './warmup-feedback.js';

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

describe('warmupFeedbackPrompt', () => {
  it('renders the expected prompt', () => {
    expect(
      formatPromptSnapshot(warmupFeedbackPrompt, {
        level: 'B1',
        grammarNames: ['Present Simple'],
        question: 'What time do you usually get up?',
        answer: 'I usually getting up at seven',
      }),
    ).toMatchSnapshot();
  });
});

describe('feedbackLine', () => {
  const norm = (t: string) =>
    t
      .toLowerCase()
      .replace(/[^a-z ]/g, '')
      .trim();
  it('praises answers that need no fix, or whose fix is the same sentence', () => {
    expect(feedbackLine({ needsFix: false, better: '' }, 'not really', 0, norm)).toBe('Nice!');
    expect(feedbackLine({ needsFix: true, better: 'Not really.' }, 'not really', 1, norm)).toBe(
      'Perfect!',
    );
  });

  it('shows the natural version when there is a real fix', () => {
    expect(
      feedbackLine(
        { needsFix: true, better: "I don't eat breakfast." },
        'I am not eating breakfast',
        0,
        norm,
      ),
    ).toBe("Better: I don't eat breakfast.");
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
