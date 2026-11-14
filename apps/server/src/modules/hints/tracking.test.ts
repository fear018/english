import { describe, expect, it } from 'vitest';
import { resolveHint } from './tracking.js';

const thresholds = { l3Used: 0.6, l3Partial: 0.3 };

describe('resolveHint (8.3)', () => {
  describe('level 1', () => {
    it('used when the keyword lemma appears (inflected)', () => {
      expect(resolveHint({ level: 1, text: 'commute' }, 'I commuted by bus', thresholds)).toBe(
        'used',
      );
      expect(resolveHint({ level: 1, text: 'gym after work' }, 'I go to the gym', thresholds)).toBe(
        'used',
      );
    });

    it('ignored otherwise', () => {
      expect(resolveHint({ level: 1, text: 'commute' }, 'I walk to my office', thresholds)).toBe(
        'ignored',
      );
    });
  });

  describe('level 2', () => {
    const hint = { level: 2 as const, text: 'On weekdays I usually...' };

    it('used when the starter words appear in the first half', () => {
      expect(
        resolveHint(hint, 'On weekdays I usually get up at seven and have a coffee', thresholds),
      ).toBe('used');
    });

    it('partial when only some words appear', () => {
      expect(
        resolveHint(hint, 'I get up at seven and have coffee, usually at home', thresholds),
      ).toBe('partial');
    });

    it('partial when all words appear only in the second half', () => {
      expect(
        resolveHint(hint, 'Well I get up early, and on weekdays I usually run', thresholds),
      ).toBe('partial');
    });

    it('ignored when none appear', () => {
      expect(resolveHint(hint, 'I like coffee', thresholds)).toBe('ignored');
    });
  });

  describe('level 3', () => {
    const hint = {
      level: 3 as const,
      text: "I've just finished the weekly report for my manager.",
    };

    it('used at similarity ≥ 0.6, even inside a longer utterance', () => {
      expect(
        resolveHint(
          hint,
          'Um, today I have just finished the weekly report for my manager, it was long',
          thresholds,
        ),
      ).toBe('used');
    });

    it('partial between 0.3 and 0.6', () => {
      expect(resolveHint(hint, 'I finished a report yesterday', thresholds)).toBe('partial');
    });

    it('ignored below 0.3', () => {
      expect(resolveHint(hint, 'I went to the cinema', thresholds)).toBe('ignored');
    });
  });
});
