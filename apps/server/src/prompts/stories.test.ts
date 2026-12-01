import { describe, expect, it } from 'vitest';
import { storyEditPrompt, storyPrompt } from './story.js';
import { storyGrammarPrompt } from './story-grammar.js';
import { storyTranslatePrompt } from './story-translate.js';
import { formatPromptSnapshot } from './types.js';

describe('story prompts', () => {
  it('renders the writer prompt', () => {
    expect(
      formatPromptSnapshot(storyPrompt, {
        level: 'B1',
        unitTitle: 'Food and cooking',
        topics: ['Cooking at home vs eating out', 'A dish you love or hate'],
        candidates: ['afford', 'recipe', 'oven', 'ingredient'],
        earlierTitles: ['The Burnt Lasagna'],
      }),
    ).toMatchSnapshot();
  });

  it('renders the editor prompt', () => {
    expect(
      formatPromptSnapshot(storyEditPrompt, {
        level: 'B2',
        title: 'The Burnt Lasagna',
        paragraphs: [
          'Leo wanted to make lasagna.',
          'He fell asleep.',
          'They ordered pizza.',
          'The end.',
        ],
        words: ['fall asleep', 'order'],
      }),
    ).toMatchSnapshot();
  });

  it('renders the reader translation prompt (fast tier)', () => {
    expect(storyTranslatePrompt.tier).toBe('fast');
    expect(
      formatPromptSnapshot(storyTranslatePrompt, {
        title: 'The 6 A.M. Plan',
        sentences: [
          {
            i: 1,
            text: 'On Sunday night, Maya made an announcement.',
            words: ['on', 'sunday', 'night', 'maya', 'made', 'announcement'],
          },
          {
            i: 2,
            text: '"We\'ll figure it out," Leo said.',
            words: ["we'll", 'figure', 'it', 'out', 'leo', 'said'],
          },
        ],
      }),
    ).toMatchSnapshot();
  });

  it('renders the story grammar prompt (main tier, cached system prompt)', () => {
    expect(storyGrammarPrompt.cacheSystem).toBe(true);
    expect(
      formatPromptSnapshot(storyGrammarPrompt, {
        title: 'The 6 A.M. Plan',
        sentences: ["I'm going home.", 'She was reading.'],
        items: [
          { code: 'PP.I_am', name: 'I am', category: 'AFF. DEC.', level: 'A1' },
          {
            code: 'TA.PROG',
            name: 'TENSE/ASPECT: PRESENT PROGRESSIVE',
            category: 'AFF. DEC.',
            level: 'A1',
          },
        ],
      }),
    ).toMatchSnapshot();
  });
});
