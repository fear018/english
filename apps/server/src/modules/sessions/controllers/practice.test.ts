import { describe, expect, it } from 'vitest';
import { lowerFirst, unitTopic } from './practice.js';

describe('opening line helpers', () => {
  it('speaks to the learner about their unit topic', () => {
    expect(unitTopic('My daily routine')).toBe('your daily routine');
    expect(unitTopic('Weekend plans')).toBe('weekend plans');
  });

  it('lowercases the first letter of a question, but not "I"', () => {
    expect(lowerFirst('What time do you get up?')).toBe('what time do you get up?');
    expect(lowerFirst("I'm curious")).toBe("I'm curious");
  });
});
