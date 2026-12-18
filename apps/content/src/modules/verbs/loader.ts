import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { verbListSchema, type VerbList } from '@engt/shared';
import { CurriculumError } from '../curriculum/loader.js';

const VERBS_FILE = fileURLToPath(new URL('../../../../../curriculum/verbs.json', import.meta.url));

/** Reads and validates the hand-made verb list. */
export async function loadVerbs(): Promise<VerbList> {
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(VERBS_FILE, 'utf8'));
  } catch (error) {
    throw new CurriculumError([
      `verbs.json: ${error instanceof Error ? error.message : 'could not be read'}`,
    ]);
  }
  const parsed = verbListSchema.safeParse(raw);
  if (!parsed.success) {
    throw new CurriculumError(
      parsed.error.issues.map((i) => `verbs.json: ${i.path.join('.') || '(root)'}: ${i.message}`),
    );
  }
  return parsed.data;
}
