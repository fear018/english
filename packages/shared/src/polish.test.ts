import { describe, expect, it } from 'vitest';
import { polishCourseFileSchema, polishCourseSchema } from './polish.js';

const line = { pl: 'kawa', ru: 'кофе' };
const course = {
  plan: [{ title: 'День 1', task: 'Слова.', links: [{ tab: 'words', id: 'drinks' }] }],
  reading: [],
  words: [{ id: 'drinks', title: 'Напитки', items: [{ line }] }],
  phrases: [],
  dialogues: [],
  grammar: [],
};

describe('polishCourseFileSchema', () => {
  it('accepts a course whose plan covers every part', () => {
    expect(polishCourseFileSchema.safeParse(course).success).toBe(true);
  });

  it('rejects a plan link to a missing part, a part in no day and a part listed twice', () => {
    const plan = [{ ...course.plan[0], links: [{ tab: 'words', id: 'food' }] }];
    const messages = (value: unknown) =>
      polishCourseFileSchema.safeParse(value).error?.issues.map((i) => i.message);
    expect(messages({ ...course, plan })).toEqual([
      'plan: no "food" in words',
      'plan: "drinks" of words is in no day',
    ]);
    expect(messages({ ...course, words: [...course.words, ...course.words] })).toEqual([
      'words: "drinks" is listed twice',
    ]);
  });
});

describe('polishCourseSchema', () => {
  it('needs the reading hint on every line', () => {
    expect(polishCourseSchema.safeParse(course).success).toBe(false);
    const words = [{ ...course.words[0], items: [{ line: { ...line, read: 'ка́ва' } }] }];
    expect(polishCourseSchema.safeParse({ ...course, words }).success).toBe(true);
  });
});
