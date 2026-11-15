import type { UnitFile } from '@engt/shared';

/** Small unit fixture for tests. */
export function unitFixture(overrides: Partial<UnitFile> = {}): UnitFile {
  return {
    id: 'daily-routine',
    order: 1,
    title: 'My daily routine',
    level: 'B1',
    vlog_theme: 'A typical weekday',
    conversation_topics: ['mornings', 'evenings'],
    warmup_prompts: ['What time do you usually get up?', 'How often do you cook?'],
    cue_cards: [
      {
        title: 'Describe a normal weekday in your life.',
        points: ['what time you get up', 'how you get to work', 'what you do in the evening'],
        closing: 'and explain what you like about your routine.',
      },
    ],
    discussion_questions: [
      'Why are some people morning people?',
      'Is it better to work from home or at the office?',
      'How have daily routines changed since your parents were young?',
    ],
    grammar_targets: [
      {
        id: 'present-simple',
        name: 'Present Simple',
        reference: 'Murphy 2',
        description: 'Habits.',
        examples: ['I get up at seven.'],
        detection_hint: 'Present Simple for habits.',
      },
    ],
    vocab_targets: [
      { lemma: 'commute', pos: 'verb', example: 'I commute by train.' },
      { lemma: 'get up', pos: 'phrasal_verb', example: 'I get up early.' },
      { lemma: 'routine', pos: 'noun', example: 'My routine is simple.' },
    ],
    ...overrides,
  };
}
