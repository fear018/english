import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { StoryFile } from '@engt/shared';
import { describe, expect, it } from 'vitest';
import { CurriculumError } from '../curriculum/loader.js';
import { loadStoryTranslations } from './loader.js';

function story(id: string, paragraphs: string[]): StoryFile {
  return {
    id,
    order: 1,
    title: id,
    level: 'B1',
    unit_id: 'unit',
    summary: 's',
    paragraphs,
    glossary: [],
    retell_points: ['a', 'b', 'c'],
    questions: ['q1', 'q2'],
  };
}

const sentence = (text: string) => ({ text, ru: 'Перевод.', words: {}, phrases: [] });

describe('loadStoryTranslations', () => {
  it('loads current translations, reports stale ones and skips missing files', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'engt-translations-'));
    await writeFile(
      join(dir, 'fresh.json'),
      JSON.stringify({ id: 'fresh', paragraphs: [[sentence('Hi there.'), sentence('Bye.')]] }),
    );
    await writeFile(
      join(dir, 'edited.json'),
      JSON.stringify({ id: 'edited', paragraphs: [[sentence('Old text.')]] }),
    );
    const result = await loadStoryTranslations(
      [story('fresh', ['Hi there. Bye.']), story('edited', ['New text.']), story('none', ['X.'])],
      dir,
    );
    expect([...result.byId.keys()]).toEqual(['fresh']);
    expect(result.stale).toEqual(['edited']);
  });

  it('rejects an invalid translation file', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'engt-translations-'));
    await writeFile(join(dir, 'bad.json'), JSON.stringify({ id: 'bad', paragraphs: 'nope' }));
    await expect(loadStoryTranslations([story('bad', ['A.'])], dir)).rejects.toBeInstanceOf(
      CurriculumError,
    );
  });
});
