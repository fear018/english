import { describe, expect, it } from 'vitest';
import { MockLlmTransport } from '../../providers/llm/index.js';
import { mockLlm } from '../../test/app.js';
import { countWords, HINT_MAX_WORDS } from './policy.js';
import { generateHint, type GenerateHintInput } from './service.js';

const base: Omit<GenerateHintInput, 'level'> = {
  learnerLevel: 'B1',
  lastAiMessage: 'What do you usually do after work?',
  partialAnswer: '',
  targets: [{ id: 'u:present-simple', label: 'Present Simple' }],
  earlierHints: [],
  recentUtterances: [],
  rejectSimilarity: 0.7,
};

function json(level: number, text: string, targetIds: string[] = []) {
  return JSON.stringify({ level, text, targetIds });
}

describe('generateHint (T-31)', () => {
  it.each([
    [1, 'gym or cooking'],
    [2, 'After work I usually...'],
    [3, 'After work I usually go to the gym or cook dinner at home.'],
  ] as const)('returns a level %s hint', async (level, text) => {
    const transport = new MockLlmTransport().enqueue(
      json(level, text, ['u:present-simple', 'bogus']),
    );
    const hint = await generateHint(mockLlm(transport), { ...base, level });
    expect(hint).toEqual({ level, text, targetIds: ['u:present-simple'], retried: false });
    expect(transport.calls[0]?.purpose).toBe('hint');
    expect(transport.calls[0]?.system).toContain(`Level ${level}`);
  });

  it('R-12: enforces the word limit per level', async () => {
    const long = 'one two three four five six seven eight nine ten eleven twelve';
    for (const level of [1, 2, 3] as const) {
      const transport = new MockLlmTransport().enqueue(json(level, `${long} ${long}`));
      const hint = await generateHint(mockLlm(transport), { ...base, level });
      expect(countWords(hint.text.replace('...', ''))).toBeLessThanOrEqual(HINT_MAX_WORDS[level]);
    }
  });

  it('uses the requested level even if the model returns another', async () => {
    const transport = new MockLlmTransport().enqueue(json(3, 'gym'));
    expect((await generateHint(mockLlm(transport), { ...base, level: 1 })).level).toBe(1);
  });

  it('R-15: rejects a hint similar to an earlier hint and regenerates once', async () => {
    const transport = new MockLlmTransport().enqueue(
      json(2, 'After work I usually go...'),
      json(2, 'In the evening I often...'),
    );
    const hint = await generateHint(mockLlm(transport), {
      ...base,
      level: 2,
      earlierHints: ['After work I usually go'],
    });
    expect(hint).toMatchObject({ text: 'In the evening I often...', retried: true });
    expect(transport.calls).toHaveLength(2);
    expect(transport.calls[1]?.system).toContain('After work I usually go...');
  });

  it('R-15: also compares with recent learner utterances', async () => {
    const transport = new MockLlmTransport().enqueue(
      json(3, 'I usually go to the gym after work.'),
      json(3, 'I like to cook something healthy for dinner.'),
    );
    const hint = await generateHint(mockLlm(transport), {
      ...base,
      level: 3,
      recentUtterances: ['After work I usually go to the gym'],
    });
    expect(hint.retried).toBe(true);
  });
});
