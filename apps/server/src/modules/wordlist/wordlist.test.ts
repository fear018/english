import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseWordlistCsv } from './wordlist.js';

const sample = readFileSync(new URL('./fixtures/sample.csv', import.meta.url), 'utf8');

describe('parseWordlistCsv', () => {
  it('parses the fixture with header, quotes and duplicate words with different pos', () => {
    const { rows, errors } = parseWordlistCsv(sample);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(8);
    expect(rows).toContainEqual({ word: 'meticulous', pos: 'adjective', level: 'C1' });
    expect(rows.filter((r) => r.word === 'work')).toHaveLength(2);
  });

  it('normalizes case and reports invalid levels', () => {
    const { rows, errors } = parseWordlistCsv('Commute,Verb,b1\nfoo,noun,Z9\n');
    expect(rows).toEqual([{ word: 'commute', pos: 'verb', level: 'B1' }]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/^line 2/);
  });

  it('skips blank lines, comments and duplicates', () => {
    const { rows } = parseWordlistCsv('# comment\n\ngo,verb,A1\ngo,verb,A2\n');
    expect(rows).toEqual([{ word: 'go', pos: 'verb', level: 'A1' }]);
  });
});
