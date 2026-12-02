import { describe, expect, it } from 'vitest';
import {
  assembleTranslation,
  isTranslationCurrent,
  TranslationIncomplete,
  translationRequest,
} from './translation.js';

const paragraphs = ['"Wait!" she said. We\'ll figure it out.', 'The end.'];

describe('story translation', () => {
  it('numbers sentences across paragraphs with their words (no articles)', () => {
    expect(translationRequest('Test', paragraphs)).toEqual({
      title: 'Test',
      sentences: [
        { i: 1, text: '"Wait!" she said.', words: ['wait', 'she', 'said'] },
        { i: 2, text: "We'll figure it out.", words: ["we'll", 'figure', 'it', 'out'] },
        { i: 3, text: 'The end.', words: ['end'] },
      ],
    });
  });

  it('keeps only words and phrases of each sentence and checks the text still matches', () => {
    const translation = assembleTranslation(paragraphs, {
      sentences: [
        { i: 1, ru: '«Стой!» — сказала она.', words: [{ w: 'Wait', ru: 'стой' }], phrases: [] },
        {
          i: 2,
          ru: 'Мы разберёмся.',
          words: [
            { w: 'figure', ru: 'поймём' },
            { w: 'banana', ru: 'банан' },
          ],
          phrases: [
            { text: 'figure it out', ru: 'разобраться' },
            { text: 'not here', ru: 'нет' },
          ],
        },
        { i: 3, ru: 'Конец.', words: [{ w: 'end', ru: 'конец' }], phrases: [] },
      ],
    });
    expect(translation[0]?.[1]).toEqual({
      text: "We'll figure it out.",
      ru: 'Мы разберёмся.',
      words: { figure: 'поймём' },
      phrases: [{ text: 'figure it out', ru: 'разобраться' }],
    });
    expect(translation[0]?.[0]?.words).toEqual({ wait: 'стой' });
    expect(isTranslationCurrent(paragraphs, translation)).toBe(true);
    expect(isTranslationCurrent(['"Wait!" she said.', 'The end.'], translation)).toBe(false);
  });

  it('rejects an output that skips sentences', () => {
    expect(() =>
      assembleTranslation(paragraphs, {
        sentences: [{ i: 1, ru: 'Стой.', words: [], phrases: [] }],
      }),
    ).toThrow(TranslationIncomplete);
  });
});
