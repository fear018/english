import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { grammarGuideSchema, type GrammarGuide } from '@engt/shared';
import { CurriculumError } from '../curriculum/loader.js';

const GRAMMAR_FILE = fileURLToPath(
  new URL('../../../../../curriculum/grammar.json', import.meta.url),
);

/** Reads and validates the hand-made grammar guide. */
export async function loadGrammarGuide(): Promise<GrammarGuide> {
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(GRAMMAR_FILE, 'utf8'));
  } catch (error) {
    throw new CurriculumError([
      `grammar.json: ${error instanceof Error ? error.message : 'could not be read'}`,
    ]);
  }
  const parsed = grammarGuideSchema.safeParse(raw);
  if (!parsed.success) {
    throw new CurriculumError(
      parsed.error.issues.map((i) => `grammar.json: ${i.path.join('.') || '(root)'}: ${i.message}`),
    );
  }
  return parsed.data;
}
