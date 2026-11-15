import type { ConversationContext } from '../modules/conversation/context.js';
import type { LlmMessage } from '../providers/llm/index.js';
import { styleBlock } from './style.js';
import type { PromptDefinition } from './types.js';

export const PARTNER_REPLY_VERSION = 3;

export interface PartnerReplyInput {
  context: ConversationContext;
  /** Free-dialog topic to focus on. */
  topic: string;
  /** Extra one-off instruction (e.g. start the free conversation, or vocabulary simplification). */
  instruction?: string;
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
      'You are chatting with an adult who is practising spoken English. Talk like a real friend having a relaxed conversation, not like a teacher or an exam. They speak; your replies are shown as text on screen.',
      `Your manner: ${context.cohostStyle}`,
      styleBlock(context.level),
      `Current topic: ${topic}. Other topics you may move to naturally: ${context.topics.join('; ')}.`,
      '',
      'Rules:',
      '- Reply in 1 to 3 short sentences. React to what they said like a person would (a short reaction, sometimes a tiny bit about yourself), then end with exactly ONE easy, open question. Never two questions in one reply.',
      '- Ask questions the way people really ask them ("So what\'s your morning like?", "Wait, how did that happen?"), never like a questionnaire ("How often do you...?" in a row).',
      '- Steer naturally toward the grammar targets and unused words below (a question about habits invites Present Simple), without making it obvious.',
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
