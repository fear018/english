import { describe, expect, it } from 'vitest';
import { verbListSchema } from './verbs.js';

const fix = { verb: 'fix', ru: 'исправлять', example: 'I fixed the bug.' };

describe('verbListSchema', () => {
  it('accepts different verbs and rejects a verb listed twice', () => {
    expect(verbListSchema.safeParse({ it: [fix], everyday: [] }).success).toBe(true);
    expect(verbListSchema.safeParse({ it: [fix], everyday: [fix] }).success).toBe(false);
  });
});
