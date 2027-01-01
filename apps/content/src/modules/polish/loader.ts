import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  POLISH_LEVELS,
  polishCourseFileSchema,
  type PolishCourseFile,
  type PolishLevel,
} from '@engt/shared';
import { CurriculumError } from '../curriculum/loader.js';

const CURRICULUM_DIR = new URL('../../../../../curriculum/', import.meta.url);

async function loadLevel(level: PolishLevel): Promise<PolishCourseFile> {
  const name = `polish-${level}.json`;
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(fileURLToPath(new URL(name, CURRICULUM_DIR)), 'utf8'));
  } catch (error) {
    throw new CurriculumError([
      `${name}: ${error instanceof Error ? error.message : 'could not be read'}`,
    ]);
  }
  const parsed = polishCourseFileSchema.safeParse(raw);
  if (!parsed.success) {
    throw new CurriculumError(
      parsed.error.issues.map((i) => `${name}: ${i.path.join('.') || '(root)'}: ${i.message}`),
    );
  }
  return parsed.data;
}

/** Reads and validates the hand-made Polish course, every level. */
export async function loadPolishCourses(): Promise<Map<PolishLevel, PolishCourseFile>> {
  const courses = new Map<PolishLevel, PolishCourseFile>();
  for (const level of POLISH_LEVELS) courses.set(level, await loadLevel(level));
  return courses;
}
