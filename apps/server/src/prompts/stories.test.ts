import { describe, expect, it } from 'vitest';
import { storyEditPrompt, storyPrompt } from './story.js';
import { translatePrompt } from './translate.js';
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

  it('renders the translation prompt (fast tier)', () => {
    const rendered = formatPromptSnapshot(translatePrompt, {
      text: 'ended up',
      context: 'They ended up ordering pizza.',
    });
    expect(translatePrompt.tier).toBe('fast');
    expect(rendered).toMatchSnapshot();
  });
});
