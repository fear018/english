import type { ConversationContext } from '../modules/conversation/context.js';
import type { LlmMessage } from '../providers/llm/index.js';
import type { PromptDefinition } from './types.js';

export const PARTNER_REPLY_VERSION = 1;

export interface PartnerReplyInput {
  context: ConversationContext;
  /** Free-dialog topic to focus on. */
  topic: string;
  /** Extra one-off instruction (e.g. start the free conversation, or vocabulary simplification). */
  instruction?: string;
}

function levelGuide(level: 'B1' | 'B2'): string {
  return level === 'B1'
    ? 'Use simple, common words (CEFR A2–B1) and short sentences. Avoid idioms and rare words.'
    : 'Use everyday B1–B2 vocabulary. A common phrasal verb or idiom is fine, nothing rare.';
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
  render: ({ context, topic, instruction }) => ({
    system: [
      'You are a conversation partner for an adult learner practising spoken English. The learner speaks; your replies are shown as text on screen.',
      `Your manner: ${context.cohostStyle}`,
      `Learner level: ${context.level}. ${levelGuide(context.level)}`,
      `Current topic: ${topic}. Other topics you may move to naturally: ${context.topics.join('; ')}.`,
      '',
      'Rules:',
      '- Reply in 1 to 3 short sentences. React briefly and personally to what the learner said, then usually end with one open question.',
      '- Make the question invite one of the grammar targets or an unused vocabulary word (for example a question about habits invites Present Simple).',
      '- Never repeat a question you already asked (see the list below). Ask about something new or go deeper.',
      '- Do not correct mistakes and do not explain grammar. If the learner made an error, you may naturally reuse the correct form in your reply.',
      '- Plain text only: no lists, no emoji, no markdown, no quotes around your reply.',
      '',
      renderContextBlock(context),
      context.askedQuestions.length > 0
        ? `Questions you already asked (do not repeat):\n${context.askedQuestions.map((q) => `- ${q}`).join('\n')}`
        : '',
      instruction ? `\nFor this reply: ${instruction}` : '',
    ]
      .filter((line) => line !== '')
      .join('\n'),
    messages: turnsToMessages(context),
  }),
};
