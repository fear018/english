import { describe, expect, it } from 'vitest';
import { grammarTargetId, unitFileSchema, vocabTargetId, type UnitFile } from './curriculum.js';

const valid: UnitFile = {
  id: 'daily-routine',
  order: 1,
  title: 'My daily routine',
  level: 'B1',
  vlog_theme: 'A typical weekday',
  conversation_topics: ['mornings'],
  warmup_prompts: ['What time do you usually get up?'],
  cue_cards: [
    {
      title: 'Describe a normal weekday.',
      points: ['when you get up', 'how you get to work'],
      closing: 'and explain what you like about it.',
    },
  ],
  discussion_questions: ['Why?', 'Is it better at home?', 'What will change?'],
  grammar_targets: [
    {
      id: 'present-simple',
      name: 'Present Simple',
      reference: 'English Grammar in Use, Unit 2',
      description: 'Habits and routines.',
      examples: ['I get up at seven.'],
      detection_hint: 'Present Simple for habits; third person -s.',
    },
  ],
  vocab_targets: [{ lemma: 'commute', pos: 'verb', example: 'I commute by train.' }],
};

function issues(value: unknown): string[] {
  const result = unitFileSchema.safeParse(value);
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
}

describe('unitFileSchema', () => {
  it('accepts a valid unit', () => {
    expect(issues(valid)).toEqual([]);
  });

  it('rejects a non-kebab id', () => {
    expect(issues({ ...valid, id: 'Daily Routine' })[0]).toMatch(/^id:/);
  });

  it('rejects an unknown level', () => {
    expect(issues({ ...valid, level: 'C1' })[0]).toMatch(/^level:/);
  });

  it('rejects missing grammar targets', () => {
    expect(issues({ ...valid, grammar_targets: [] })[0]).toMatch(/^grammar_targets/);
  });

  it('rejects unknown keys', () => {
    expect(issues({ ...valid, extra: true }).length).toBeGreaterThan(0);
  });

  it('rejects duplicate grammar ids and vocab items', () => {
    const grammar = valid.grammar_targets[0];
    const vocab = valid.vocab_targets[0];
    if (!grammar || !vocab) throw new Error('fixture');
    const result = issues({
      ...valid,
      grammar_targets: [grammar, grammar],
      vocab_targets: [vocab, vocab],
    });
    expect(result.some((m) => m.includes('Duplicate grammar'))).toBe(true);
    expect(result.some((m) => m.includes('Duplicate vocab'))).toBe(true);
  });

  it('rejects uppercase lemmas and unknown parts of speech', () => {
    expect(
      issues({ ...valid, vocab_targets: [{ lemma: 'Commute', pos: 'verb', example: 'x' }] }),
    ).toHaveLength(1);
    expect(
      issues({ ...valid, vocab_targets: [{ lemma: 'commute', pos: 'thing', example: 'x' }] }),
    ).toHaveLength(1);
  });
});

describe('target ids', () => {
  it('derives stable ids', () => {
    expect(grammarTargetId('daily-routine', 'present-simple')).toBe('daily-routine:present-simple');
    expect(vocabTargetId('daily-routine', 'get up', 'phrasal_verb')).toBe(
      'daily-routine:get_up:phrasal_verb',
    );
  });
});
