import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CurriculumError, loadCurriculum } from './loader.js';

describe('repository curriculum (T-13)', () => {
  it('has 20 valid units in order (B1, then B2), each with IELTS parts', async () => {
    const units = await loadCurriculum();
    expect(units.map((u) => u.order)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(units.filter((u) => u.level === 'B2').map((u) => u.order)).toEqual([17, 18, 19, 20]);
    const cardTitles = units.flatMap((u) => u.cue_cards.map((c) => c.title));
    expect(new Set(cardTitles).size).toBe(cardTitles.length);
    for (const unit of units) {
      expect(unit.grammar_targets.length).toBeGreaterThanOrEqual(1);
      expect(unit.vocab_targets).toHaveLength(10);
      expect(unit.conversation_topics).toHaveLength(5);
      expect(unit.warmup_prompts).toHaveLength(6);
      expect(unit.cue_cards).toHaveLength(6);
      expect(unit.discussion_questions.length).toBeGreaterThanOrEqual(8);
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
