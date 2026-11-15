import { describe, expect, it } from 'vitest';
import { prettyItemName } from './ProfileSections';

describe('prettyItemName', () => {
  it('sentence-cases all-caps item names and keeps short items', () => {
    expect(prettyItemName('TENSE/ASPECT: PAST (BE)')).toBe('Tense/aspect: past (be)');
    expect(prettyItemName('I am')).toBe('I am');
    expect(prettyItemName('too ADJ/ADV to+INFINITIVE')).toBe('too ADJ/ADV to+INFINITIVE');
  });
});
