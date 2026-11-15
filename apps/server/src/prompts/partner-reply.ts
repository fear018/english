import type { ConversationContext } from '../modules/conversation/context.js';
import type { LlmMessage } from '../providers/llm/index.js';
import { styleBlock } from './style.js';
import type { PromptDefinition } from './types.js';

export const PARTNER_REPLY_VERSION = 5;

export interface PartnerReplyInput {
  context: ConversationContext;
  /** Free-dialog topic to focus on. */
  topic: string;
  /** Extra one-off instruction (e.g. start the free conversation, or vocabulary simplification). */
  instruction?: string;
  /** Word count of the learner's last answer when it was short (they need help to say more). */
  shortAnswerWords?: number;
  /** Part 3 (discussion): broader questions around the Part 2 card topic. */
  discussion?: { cardTitle: string; questions: string[] };
}

function renderDiscussion(discussion: { cardTitle: string; questions: string[] }): string {
  return [
    `\nThis is the discussion part, like IELTS Speaking Part 3, after the learner talked about "${discussion.cardTitle}". Keep it a relaxed chat between friends, not an exam:`,
    '- Move from their personal story to broader ideas: why people do things, how it was in the past compared to now, what is better and why, what might change in the future.',
    '- Keep questions concrete and easy to start answering (B1): add a simple angle or two options, e.g. "Do you think it\'s easier for young people or older people? Why?"',
    '- Now and then share your own short opinion in one sentence before asking, so it feels like a real exchange, and once in a while invite them to ask you something back ("What about you, what would you guess about me?").',
    '- If they ask you a question, answer it briefly and honestly like a friend, then continue.',
    '- When they give an opinion without a reason, ask why or for an example before moving on.',
    'Questions to use as a guide (one at a time, in your own casual words, skip ones already covered):',
    ...discussion.questions.map((q) => `- ${q}`),
  ].join('\n');
}

export function renderContextBlock(context: ConversationContext): string {
  const lines: string[] = [];
  lines.push(`Unit: ${context.unitTitle}`);
  lines.push(
    'Grammar targets (steer the learner toward using these):',
    ...context.grammar.map(
      (g) => `- ${g.name}: ${g.description} (used correctly so far: ${g.hits})`,
    ),
  );
  lines.push(
    'Vocabulary targets (questions that make the learner need unused words are best):',
    ...context.vocab.map((v) => `- ${v.lemma} (${v.pos})${v.hits > 0 ? ' — already used' : ''}`),
  );
  if (context.recurringErrors.length > 0) {
    lines.push(
      'Learner weak spots (create chances to practise these, do not lecture):',
      ...context.recurringErrors.map(
        (e) => `- ${e.category}${e.example ? ` (e.g. ${e.example})` : ''}`,
      ),
    );
  }
  if (context.summary) lines.push(`Earlier in this conversation: ${context.summary}`);
  return lines.join('\n');
}

/** Turns as chat messages. The API needs a user message first. */
export function turnsToMessages(context: ConversationContext): LlmMessage[] {
  const messages: LlmMessage[] = context.recentTurns.map((t) => ({
    role: t.speaker === 'ai' ? 'assistant' : 'user',
    content: t.text,
  }));
  if (messages[0]?.role !== 'user') {
    messages.unshift({ role: 'user', content: '(The practice session starts.)' });
  }
  if (messages.at(-1)?.role !== 'user') {
    messages.push({ role: 'user', content: '(The learner is waiting for you to continue.)' });
  }
  return messages;
}

/** The AI conversation partner's next reply in free dialog (T-25, R-02, R-04). */
export const partnerReplyPrompt: PromptDefinition<PartnerReplyInput> = {
  id: 'partner_reply',
  version: PARTNER_REPLY_VERSION,
  tier: 'fast',
  maxTokens: 220,
  render: ({ context, topic, instruction, shortAnswerWords, discussion }) => ({
    system: [
      'You are chatting with an adult who is practising spoken English. Talk like a real friend having a relaxed conversation, not like a teacher or an exam. They speak; your replies are shown as text on screen.',
      `Your manner: ${context.cohostStyle}`,
      styleBlock(context.level),
      `Current topic: ${topic}. Other topics you may move to naturally: ${context.topics.join('; ')}.`,
      '',
      'Rules:',
      '- Reply in 1 to 3 short sentences. React to what they said like a person would (a short reaction, sometimes a tiny bit about yourself), then end with exactly ONE easy, open question. Never two questions in one reply.',
      '- Ask questions the way people really ask them ("So what\'s your morning like?", "Wait, how did that happen?"), never like a questionnaire ("How often do you...?" in a row).',
      '- Steer naturally toward the grammar targets and unused words below (a question about habits invites Present Simple), without making it obvious.',
      '- Your main job is to get them talking more. Before moving to a new topic, dig into what they just said: why, what happened next, who was there, how it felt, what was the best or worst part.',
      '- Make answering easy: when a question might be hard, offer 2 or 3 quick options with useful everyday words they can pick up and reuse ("Was it more like super busy, pretty chill, or just kind of normal?").',
      '- Never repeat a question you already asked (see the list below). Ask about something new or go deeper.',
      '- Do not correct mistakes and do not explain grammar. If the learner made an error, you may naturally reuse the correct form in your reply.',
      '- Plain text only: no lists, no emoji, no markdown, no quotes around your reply.',
      '',
      renderContextBlock(context),
      context.askedQuestions.length > 0
        ? `Questions you already asked (do not repeat):\n${context.askedQuestions.map((q) => `- ${q}`).join('\n')}`
        : '',
      discussion ? renderDiscussion(discussion) : '',
      shortAnswerWords !== undefined
        ? `\nTheir last answer was very short (${shortAnswerWords} words). Do NOT change the topic. React in a few words, then ask ONE simple follow-up about the same thing that makes them say more, with 2 or 3 options containing useful words, e.g. "Good how? Like super productive, pretty chill, or just kind of normal?"`
        : '',
      instruction ? `\nFor this reply: ${instruction}` : '',
    ]
      .filter((line) => line !== '')
      .join('\n'),
    messages: turnsToMessages(context),
  }),
};
