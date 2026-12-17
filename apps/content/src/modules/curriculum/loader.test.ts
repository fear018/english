import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CurriculumError, loadCurriculum } from './loader.js';

describe('repository curriculum', () => {
  it('has 22 valid topic units in order (B1, then B2)', async () => {
    const units = await loadCurriculum();
    expect(units.map((u) => u.order)).toEqual(Array.from({ length: 22 }, (_, i) => i + 1));
    expect(units.filter((u) => u.level === 'B2').map((u) => u.order)).toEqual([
      17, 18, 19, 20, 21, 22,
    ]);
    for (const unit of units) expect(unit.conversation_topics.length).toBeGreaterThanOrEqual(3);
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
