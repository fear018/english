import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { collocationGuideSchema, type CollocationGuide } from '@engt/shared';
import { CurriculumError } from '../curriculum/loader.js';

const COLLOCATIONS_FILE = fileURLToPath(
  new URL('../../../../../curriculum/collocations.json', import.meta.url),
);

/** Reads and validates the hand-made collocation list. */
export async function loadCollocations(): Promise<CollocationGuide> {
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(COLLOCATIONS_FILE, 'utf8'));
  } catch (error) {
    throw new CurriculumError([
      `collocations.json: ${error instanceof Error ? error.message : 'could not be read'}`,
    ]);
  }
  const parsed = collocationGuideSchema.safeParse(raw);
  if (!parsed.success) {
    throw new CurriculumError(
      parsed.error.issues.map(
        (i) => `collocations.json: ${i.path.join('.') || '(root)'}: ${i.message}`,
      ),
    );
  }
  return parsed.data;
}
