import { describe, expect, it } from 'vitest';
import { MemoryLlmCallLogger, LlmService, MockLlmTransport } from '../providers/llm/index.js';
import { rollingSummaryPrompt } from './rolling-summary.js';
import { formatPromptSnapshot, runTextPrompt, toRequest } from './types.js';

const input = {
  previousSummary: 'The learner works as a designer.',
  turns: [
    { speaker: 'ai' as const, text: 'What do you usually do after work?' },
    { speaker: 'user' as const, text: 'I usually go to the gym, and sometimes I cook.' },
  ],
};

describe('rollingSummaryPrompt', () => {
  it('renders the expected prompt', () => {
    expect(formatPromptSnapshot(rollingSummaryPrompt, input)).toMatchSnapshot();
  });

  it('builds a request with id as purpose and the fast tier', () => {
    const request = toRequest(rollingSummaryPrompt, input, { sessionId: 's1' });
    expect(request).toMatchObject({
      purpose: 'rolling_summary',
      tier: 'fast',
      maxTokens: 400,
      sessionId: 's1',
    });
  });

  it('runs through the LLM client', async () => {
    const transport = new MockLlmTransport().on('rolling_summary', 'Summary text.');
    const llm = new LlmService({
      transport,
      logger: new MemoryLlmCallLogger(),
      models: { fast: 'f', main: 'm' },
    });
    await expect(runTextPrompt(llm, rollingSummaryPrompt, input)).resolves.toBe('Summary text.');
  });
});
