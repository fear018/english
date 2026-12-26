import { describe, expect, it } from 'vitest';
import { collocationGuideSchema } from './collocations.js';

const item = { text: 'make a decision', ru: 'принять решение', level: 'B1', example: 'I made it.' };

describe('collocationGuideSchema', () => {
  it('accepts different collocations', () => {
    const guide = { groups: [{ id: 'make', title: 'Make', items: [item] }] };
    expect(collocationGuideSchema.safeParse(guide).success).toBe(true);
  });

  it('rejects a collocation listed twice, in any case, and a group listed twice', () => {
    const twice = {
      groups: [
        { id: 'make', title: 'Make', items: [item] },
        { id: 'work', title: 'Work', items: [{ ...item, text: 'Make a decision' }] },
      ],
    };
    expect(collocationGuideSchema.safeParse(twice).success).toBe(false);
    const sameGroup = {
      groups: [
        { id: 'make', title: 'Make', items: [item] },
        { id: 'make', title: 'Make', items: [{ ...item, text: 'make sense' }] },
      ],
    };
    expect(collocationGuideSchema.safeParse(sameGroup).success).toBe(false);
  });

  it('rejects a level outside B1–C1', () => {
    const guide = { groups: [{ id: 'make', title: 'Make', items: [{ ...item, level: 'A2' }] }] };
    expect(collocationGuideSchema.safeParse(guide).success).toBe(false);
  });
});
