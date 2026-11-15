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

describe('fix and repeat helpers', () => {
  it('accepts a repetition of the corrected or the natural version', async () => {
    const { isRepeatOf } = await import('./practice.js');
    const target = {
      corrected: 'Yesterday I went to the shop and bought some bread.',
      natural: 'I went to the store yesterday and grabbed some bread.',
    };
    expect(isRepeatOf('yesterday I went to the shop and bought some bread', target)).toBe(true);
    expect(isRepeatOf('um I went to the store yesterday and grabbed some bread', target)).toBe(
      true,
    );
    expect(isRepeatOf('I like coffee', target)).toBe(false);
  });

  it('builds warm-up feedback from the repeat outcome and the check', async () => {
    const { warmupFeedback } = await import('./practice.js');
    expect(warmupFeedback('done', null, 0)).toBe("That's it!");
    expect(warmupFeedback('skipped', null, 0)).toContain('keep going');
    expect(
      warmupFeedback(null, { needsFix: true, corrected: 'x', natural: 'x', notes: [] }, 0),
    ).toBe('');
    expect(warmupFeedback(null, null, 0)).toBe('Nice!');
  });
});
