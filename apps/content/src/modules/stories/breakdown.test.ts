import type { StoryBreakdown } from '@engt/shared';
import { describe, expect, it } from 'vitest';
import { breakdownProblems } from './breakdown.js';

const breakdown = (text: string): StoryBreakdown => ({
  parts: [{ role: 'hook', what: 'Начало.', phrases: [{ text, ru: 'р', template: 't' }] }],
});
const stories = [{ id: 'radio', paragraphs: ['I broke a radio.', 'He laughed.'] }];

describe('breakdownProblems', () => {
  it('accepts phrases that are in the story, and stories without a breakdown', () => {
    expect(breakdownProblems({ radio: breakdown('broke a radio') }, stories)).toEqual([]);
    expect(breakdownProblems({}, stories)).toEqual([]);
  });

  it('reports a phrase that is not in the story', () => {
    expect(breakdownProblems({ radio: breakdown('broke a clock') }, stories)).toEqual([
      '"radio" does not contain "broke a clock"',
    ]);
  });
});
