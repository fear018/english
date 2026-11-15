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

describe('usesPhrase (word bank)', () => {
  it('matches phrases in another form and ignores missing ones', async () => {
    const { usesPhrase } = await import('./practice.js');
    expect(usesPhrase('Honestly it was pretty hectic today', 'pretty hectic')).toBe(true);
    expect(usesPhrase('I ran a few errands after work', 'run some errands')).toBe(false);
    expect(usesPhrase('I ran some errands after work', 'run some errands')).toBe(true);
    expect(usesPhrase('We got so much done', 'get done')).toBe(true);
  });
});
