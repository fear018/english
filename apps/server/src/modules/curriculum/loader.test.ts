import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CurriculumError, loadCurriculum } from './loader.js';

describe('repository curriculum (T-13)', () => {
  it('has 10 valid B1 units in order, each with IELTS parts', async () => {
    const units = await loadCurriculum();
    expect(units.map((u) => u.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const unit of units) {
      expect(unit.level).toBe('B1');
      expect(unit.grammar_targets.length).toBeGreaterThanOrEqual(1);
      expect(unit.vocab_targets).toHaveLength(10);
      expect(unit.conversation_topics).toHaveLength(5);
      expect(unit.warmup_prompts).toHaveLength(6);
      expect(unit.cue_cards).toHaveLength(3);
      expect(unit.discussion_questions).toHaveLength(8);
    }
  });
});

describe('loadCurriculum', () => {
  async function dirWith(files: Record<string, string>) {
    const dir = await mkdtemp(join(tmpdir(), 'engt-curriculum-'));
    for (const [name, content] of Object.entries(files)) {
      await writeFile(join(dir, name), content);
    }
    return dir;
  }

  it('reports invalid JSON and schema problems with file names', async () => {
    const dir = await dirWith({ 'a.json': '{ nope', 'b.json': JSON.stringify({ id: 'x' }) });
    try {
      await loadCurriculum(dir);
      expect.fail('expected CurriculumError');
    } catch (error) {
      expect(error).toBeInstanceOf(CurriculumError);
      const problems = (error as CurriculumError).problems;
      expect(problems.some((p) => p.startsWith('a.json: invalid JSON'))).toBe(true);
      expect(problems.some((p) => p.startsWith('b.json:'))).toBe(true);
    }
  });
});
