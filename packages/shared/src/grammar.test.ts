import { describe, expect, it } from 'vitest';
import { grammarGuideSchema, type GrammarTopic } from './grammar.js';

const topic = (id: string, priority: GrammarTopic['priority']): GrammarTopic => ({
  id,
  title: id,
  section: 'Tenses',
  priority,
  blocks: [{ kind: 'list', items: [{ text: 'I work.', ru: 'Я работаю.' }] }],
});
const valid = (...topics: GrammarTopic[]) => grammarGuideSchema.safeParse({ topics }).success;

describe('grammarGuideSchema', () => {
  it('accepts topics ordered from high to low priority', () => {
    expect(valid(topic('a', 'high'), topic('b', 'medium'), topic('c', 'low'))).toBe(true);
    expect(valid(topic('a', 'medium'), topic('b', 'high'))).toBe(false);
  });

  it('rejects a topic listed twice', () => {
    expect(valid(topic('a', 'high'), topic('a', 'high'))).toBe(false);
  });

  it('accepts a past, present or future time and rejects any other', () => {
    expect(valid({ ...topic('a', 'high'), time: 'past' })).toBe(true);
    expect(
      grammarGuideSchema.safeParse({ topics: [{ ...topic('a', 'high'), time: 'now' }] }).success,
    ).toBe(false);
  });
});
