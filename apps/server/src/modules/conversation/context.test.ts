import type { UnitDetail } from '@engt/shared';
import { describe, expect, it } from 'vitest';
import type { TranscriptTurn } from '../sessions/live-session.js';
import {
  buildConversationContext,
  extractQuestions,
  turnsToSummarize,
  type ContextInput,
} from './context.js';

export const unitDetailFixture: UnitDetail = {
  id: 'daily-routine',
  order: 1,
  title: 'My daily routine',
  level: 'B1',
  vlogTheme: 'A typical weekday',
  status: 'active',
  grammarTargets: [{ id: 'daily-routine:present-simple', name: 'Present Simple' }],
  vocabCount: 3,
  progress: {
    practiceSessions: 0,
    grammarCorrect: {},
    vocabUsed: [],
    vocabCoverage: 0,
    completedAt: null,
  },
  requirements: { grammarCorrectMin: 5, vocabCoverageMin: 0.7, practiceSessionsMin: 3 },
  conversationTopics: ['mornings', 'evenings'],
  warmupPrompts: ['What time do you usually get up?', 'How often do you cook?'],
  cueCards: [
    {
      title: 'Describe a normal weekday in your life.',
      points: ['what time you get up', 'how you get to work', 'what you do in the evening'],
      closing: 'and explain what you like about your routine.',
    },
  ],
  discussionQuestions: ['Why are some people morning people?', 'Is it better to work from home?'],
  grammar: [
    {
      id: 'daily-routine:present-simple',
      key: 'present-simple',
      name: 'Present Simple',
      reference: 'Murphy 2',
      description: 'Habits.',
      examples: ['I get up at seven.'],
      detectionHint: 'Present Simple for habits.',
    },
  ],
  vocab: [
    { id: 'daily-routine:commute:verb', lemma: 'commute', pos: 'verb', example: 'x' },
    { id: 'daily-routine:get_up:phrasal_verb', lemma: 'get up', pos: 'phrasal_verb', example: 'x' },
    { id: 'daily-routine:routine:noun', lemma: 'routine', pos: 'noun', example: 'x' },
  ],
};

function turns(count: number, textLength = 20): TranscriptTurn[] {
  return Array.from({ length: count }, (_, i) => ({
    speaker: i % 2 === 0 ? 'ai' : 'user',
    turnIndex: i,
    text: i % 2 === 0 ? `Question number ${i}?` : 'x'.repeat(textLength),
  }));
}

function input(overrides: Partial<ContextInput> = {}): ContextInput {
  return {
    unit: unitDetailFixture,
    level: 'B1',
    cohostStyle: 'Friendly',
    hitCounts: {},
    recurringErrors: [],
    rollingSummary: null,
    summarizedThroughTurn: -1,
    turns: turns(4),
    hintsShown: [],
    ...overrides,
  };
}

describe('extractQuestions', () => {
  it('finds question sentences', () => {
    expect(extractQuestions('Nice! What do you do after work? And on weekends?')).toEqual([
      'What do you do after work?',
      'And on weekends?',
    ]);
  });
});

describe('buildConversationContext', () => {
  it('keeps all recent turns within budget and lists asked questions', () => {
    const context = buildConversationContext(input());
    expect(context.recentTurns).toHaveLength(4);
    expect(context.overflowTurns).toEqual([]);
    expect(context.askedQuestions).toEqual(['Question number 0?', 'Question number 2?']);
  });

  it('trims the oldest turns to the token budget', () => {
    const context = buildConversationContext(input({ turns: turns(20, 400), verbatimBudget: 600 }));
    expect(context.recentTurns.length).toBeLessThan(20);
    expect(context.recentTurns.at(-1)?.turnIndex).toBe(19);
    expect(context.overflowTurns.length + context.recentTurns.length).toBe(20);
    expect(context.overflowTurns[0]?.turnIndex).toBe(0);
  });

  it('skips turns already folded into the summary', () => {
    const context = buildConversationContext(
      input({ turns: turns(10), summarizedThroughTurn: 5, rollingSummary: 'Earlier...' }),
    );
    expect(context.recentTurns.map((t) => t.turnIndex)).toEqual([6, 7, 8, 9]);
    expect(context.summary).toBe('Earlier...');
    // R-04: questions from summarized turns still count as asked.
    expect(context.askedQuestions).toContain('Question number 0?');
  });

  it('puts unused vocab first and carries hit counts', () => {
    const context = buildConversationContext(
      input({ hitCounts: { 'daily-routine:commute:verb': 2, 'daily-routine:present-simple': 3 } }),
    );
    expect(context.vocab.map((v) => v.lemma)).toEqual(['get up', 'routine', 'commute']);
    expect(context.grammar[0]?.hits).toBe(3);
  });

  it('keeps the top 3 recurring errors with an example', () => {
    const context = buildConversationContext(
      input({
        recurringErrors: [
          {
            category: 'third person -s',
            count: 5,
            examples: [{ original: 'she go', corrected: 'she goes' }],
          },
          { category: 'articles', count: 3, examples: [] },
          { category: 'past forms', count: 2, examples: [] },
          { category: 'prepositions', count: 1, examples: [] },
        ],
      }),
    );
    expect(context.recurringErrors).toEqual([
      { category: 'third person -s', example: 'she go → she goes' },
      { category: 'articles', example: null },
      { category: 'past forms', example: null },
    ]);
  });
});

describe('turnsToSummarize', () => {
  it('waits until 6 turns can be folded while keeping 4 verbatim', () => {
    expect(turnsToSummarize(turns(9), -1, [])).toEqual([]);
    expect(turnsToSummarize(turns(10), -1, []).map((t) => t.turnIndex)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('counts only unsummarized turns', () => {
    expect(turnsToSummarize(turns(14), 5, [])).toEqual([]);
    expect(turnsToSummarize(turns(16), 5, []).map((t) => t.turnIndex)).toEqual([
      6, 7, 8, 9, 10, 11,
    ]);
  });

  it('summarizes overflow immediately', () => {
    const overflow = turns(2);
    expect(turnsToSummarize(turns(3), -1, overflow)).toBe(overflow);
  });
});
