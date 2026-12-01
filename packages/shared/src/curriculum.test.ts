import { describe, expect, it } from 'vitest';
import { unitFileSchema, type UnitFile } from './curriculum.js';

const valid: UnitFile = {
  id: 'daily-routine',
  order: 1,
  title: 'My daily routine',
  level: 'B1',
  conversation_topics: ['mornings'],
};

describe('unitFileSchema', () => {
  it('accepts a valid unit', () => {
    expect(unitFileSchema.parse(valid)).toEqual(valid);
  });

  it('rejects bad ids, empty topics and unknown fields', () => {
    expect(unitFileSchema.safeParse({ ...valid, id: 'Daily Routine' }).success).toBe(false);
    expect(unitFileSchema.safeParse({ ...valid, conversation_topics: [] }).success).toBe(false);
    expect(unitFileSchema.safeParse({ ...valid, cue_cards: [] }).success).toBe(false);
  });
});
