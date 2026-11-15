import { describe, expect, it } from 'vitest';
import type { CefrLevel } from '../wordlist/wordlist.js';
import { cardStrength, cefrBand, cefrDistribution, grammarStatus } from './compute.js';

describe('grammarStatus', () => {
  it('not started → practising → mastered at the unit threshold', () => {
    expect(grammarStatus(0, 0, 5)).toBe('not_started');
    expect(grammarStatus(0, 2, 5)).toBe('practising');
    expect(grammarStatus(4, 9, 5)).toBe('practising');
    expect(grammarStatus(5, 6, 5)).toBe('mastered');
  });
});

describe('cardStrength', () => {
  it('new, learning, known', () => {
    expect(cardStrength(0, 0)).toBe('new');
    expect(cardStrength(2, 3)).toBe('learning');
    expect(cardStrength(4, 21)).toBe('known');
  });
});

describe('cefrBand', () => {
  it('groups levels into four bands', () => {
    expect((['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const).map(cefrBand)).toEqual([
      'A1-A2',
      'A1-A2',
      'B1',
      'B2',
      'C1-C2',
      'C1-C2',
    ]);
  });
});

describe('cefrDistribution', () => {
  const levels = new Map<string, CefrLevel>([
    ['go', 'A1'],
    ['commute', 'B1'],
    ['deadline', 'B2'],
    ['ubiquitous', 'C2'],
  ]);
  const levelOf = (w: string) => levels.get(w);

  it('counts distinct content words per band, matching by token or lemma', () => {
    const result = cefrDistribution(
      [
        { token: 'went', lemma: 'go' },
        { token: 'go', lemma: 'go' },
        { token: 'commuted', lemma: 'commute' },
        { token: 'deadlines', lemma: 'deadline' },
        { token: 'ubiquitous', lemma: 'ubiquitous' },
        { token: 'zorbing', lemma: 'zorb' },
      ],
      levelOf,
    );
    expect(result).toEqual({ bands: { 'A1-A2': 1, B1: 1, B2: 1, 'C1-C2': 1 }, unlisted: 1 });
  });
});
