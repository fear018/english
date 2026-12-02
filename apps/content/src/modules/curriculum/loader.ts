import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unitFileSchema, type UnitFile } from '@engt/shared';

export const DEFAULT_CURRICULUM_DIR = fileURLToPath(
  new URL('../../../../../curriculum/units', import.meta.url),
);

export class CurriculumError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid curriculum:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'CurriculumError';
  }
}

/** Reads and validates every unit file. Throws CurriculumError listing all problems. */
export async function loadCurriculum(dir: string = DEFAULT_CURRICULUM_DIR): Promise<UnitFile[]> {
  const files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort();
  const problems: string[] = [];
  const units: UnitFile[] = [];

  for (const file of files) {
    let raw: unknown;
    try {
      raw = JSON.parse(await readFile(join(dir, file), 'utf8'));
    } catch (error) {
      problems.push(
        `${file}: invalid JSON (${error instanceof Error ? error.message : 'parse error'})`,
      );
      continue;
    }
    const parsed = unitFileSchema.safeParse(raw);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        problems.push(`${file}: ${issue.path.join('.') || '(root)'}: ${issue.message}`);
      }
      continue;
    }
    units.push(parsed.data);
  }

  const ids = new Map<string, number>();
  const orders = new Map<number, string>();
  for (const unit of units) {
    ids.set(unit.id, (ids.get(unit.id) ?? 0) + 1);
    const other = orders.get(unit.order);
    if (other) problems.push(`Units "${other}" and "${unit.id}" share order ${unit.order}`);
    orders.set(unit.order, unit.id);
  }
  for (const [id, count] of ids) {
    if (count > 1) problems.push(`Unit id "${id}" is used by ${count} files`);
  }

  if (problems.length > 0) throw new CurriculumError(problems);
  return units.sort((a, b) => a.order - b.order);
}
