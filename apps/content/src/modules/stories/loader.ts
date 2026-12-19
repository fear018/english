import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  storyBreakdownsFileSchema,
  storyFileSchema,
  storyGrammarFileSchema,
  storyTopicsFileSchema,
  storyTranslationFileSchema,
  storyUsefulnessFileSchema,
  type StoryBreakdownsFile,
  type StoryFile,
  type StoryGrammarFile,
  type StoryTopicsFile,
  type StoryTranslation,
  type StoryUsefulnessFile,
} from '@engt/shared';
import type { z } from 'zod';
import { CurriculumError } from '../curriculum/loader.js';
import { breakdownProblems } from './breakdown.js';
import { storyTextHash } from './grammar.js';
import { isTranslationCurrent } from './translation.js';

export const DEFAULT_STORIES_DIR = fileURLToPath(
  new URL('../../../../../curriculum/stories', import.meta.url),
);

/**
 * Reads and validates every story file. `unitIds` (when given) must contain each story's unit.
 * Throws CurriculumError listing all problems. A missing directory means no stories.
 */
export async function loadStories(
  dir: string = DEFAULT_STORIES_DIR,
  unitIds?: Set<string>,
): Promise<StoryFile[]> {
  let names: string[];
  try {
    names = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort();
  } catch {
    return [];
  }
  const problems: string[] = [];
  const stories: StoryFile[] = [];
  for (const file of names) {
    let raw: unknown;
    try {
      raw = JSON.parse(await readFile(join(dir, file), 'utf8'));
    } catch (error) {
      problems.push(
        `${file}: invalid JSON (${error instanceof Error ? error.message : 'parse error'})`,
      );
      continue;
    }
    const parsed = storyFileSchema.safeParse(raw);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        problems.push(`${file}: ${issue.path.join('.') || '(root)'}: ${issue.message}`);
      }
      continue;
    }
    if (unitIds && !unitIds.has(parsed.data.unit_id)) {
      problems.push(`${file}: unknown unit "${parsed.data.unit_id}"`);
    }
    stories.push(parsed.data);
  }
  const ids = new Set<string>();
  const orders = new Map<number, string>();
  for (const story of stories) {
    if (ids.has(story.id)) problems.push(`Story id "${story.id}" is used by more than one file`);
    ids.add(story.id);
    const other = orders.get(story.order);
    if (other) problems.push(`Stories "${other}" and "${story.id}" share order ${story.order}`);
    orders.set(story.order, story.id);
  }
  if (problems.length > 0) throw new CurriculumError(problems);
  return stories.sort((a, b) => a.order - b.order);
}

export const DEFAULT_TRANSLATIONS_DIR = fileURLToPath(
  new URL('../../../../../curriculum/story-translations', import.meta.url),
);

export interface LoadedTranslations {
  /** Story id → translation that matches the story's current text. */
  byId: Map<string, StoryTranslation>;
  /** Stories whose translation no longer matches the text (left out; re-run the translator). */
  stale: string[];
}

/**
 * Reads `<story id>.json` translation files for the given stories. Invalid files throw
 * CurriculumError; translations of edited stories are reported as stale and left out.
 */
export async function loadStoryTranslations(
  stories: StoryFile[],
  dir: string = DEFAULT_TRANSLATIONS_DIR,
): Promise<LoadedTranslations> {
  const byId = new Map<string, StoryTranslation>();
  const stale: string[] = [];
  const problems: string[] = [];
  for (const story of stories) {
    let raw: unknown;
    try {
      raw = JSON.parse(await readFile(join(dir, `${story.id}.json`), 'utf8'));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      problems.push(`${story.id}.json: invalid JSON`);
      continue;
    }
    const parsed = storyTranslationFileSchema.safeParse(raw);
    if (!parsed.success || parsed.data.id !== story.id) {
      problems.push(`${story.id}.json: not a valid translation of "${story.id}"`);
      continue;
    }
    if (isTranslationCurrent(story.paragraphs, parsed.data.paragraphs)) {
      byId.set(story.id, parsed.data.paragraphs);
    } else {
      stale.push(story.id);
    }
  }
  if (problems.length > 0) throw new CurriculumError(problems);
  return { byId, stale };
}

export const DEFAULT_GRAMMAR_DIR = fileURLToPath(
  new URL('../../../../../curriculum/story-grammar', import.meta.url),
);

export interface LoadedStoryGrammar {
  /** Story id → grammar items made for the story's current text. */
  byId: Map<string, StoryGrammarFile['items']>;
  /** Stories whose grammar file was made for an older text (left out). */
  stale: string[];
}

/** Reads `<story id>.json` grammar files for the given stories (missing files are skipped). */
export async function loadStoryGrammar(
  stories: StoryFile[],
  dir: string = DEFAULT_GRAMMAR_DIR,
): Promise<LoadedStoryGrammar> {
  const byId = new Map<string, StoryGrammarFile['items']>();
  const stale: string[] = [];
  const problems: string[] = [];
  for (const story of stories) {
    let raw: unknown;
    try {
      raw = JSON.parse(await readFile(join(dir, `${story.id}.json`), 'utf8'));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      problems.push(`story-grammar/${story.id}.json: invalid JSON`);
      continue;
    }
    const parsed = storyGrammarFileSchema.safeParse(raw);
    if (!parsed.success || parsed.data.id !== story.id) {
      problems.push(`story-grammar/${story.id}.json: not a valid grammar file of "${story.id}"`);
      continue;
    }
    if (parsed.data.text_hash === storyTextHash(story.paragraphs)) {
      byId.set(story.id, parsed.data.items);
    } else {
      stale.push(story.id);
    }
  }
  if (problems.length > 0) throw new CurriculumError(problems);
  return { byId, stale };
}

const CURRICULUM_DIR = fileURLToPath(new URL('../../../../../curriculum', import.meta.url));

/** Reads a hand-made `story id → value` file. Entries of unknown stories are an error. */
async function loadByStoryId<T>(
  name: string,
  schema: z.ZodType<Record<string, T>>,
  stories: StoryFile[],
): Promise<Record<string, T>> {
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(join(CURRICULUM_DIR, name), 'utf8'));
  } catch (error) {
    throw new CurriculumError([
      `${name}: ${error instanceof Error ? error.message : 'could not be read'}`,
    ]);
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new CurriculumError(
      parsed.error.issues.map((i) => `${name}: ${i.path.join('.') || '(root)'}: ${i.message}`),
    );
  }
  const ids = new Set(stories.map((s) => s.id));
  const unknown = Object.keys(parsed.data).filter((id) => !ids.has(id));
  if (unknown.length > 0)
    throw new CurriculumError(unknown.map((id) => `${name}: no story "${id}"`));
  return parsed.data;
}

/** The hand-made usefulness ratings. */
export function loadStoryUsefulness(stories: StoryFile[]): Promise<StoryUsefulnessFile> {
  return loadByStoryId('story-usefulness.json', storyUsefulnessFileSchema, stories);
}

/** The hand-made main topic of each story. */
export function loadStoryTopics(stories: StoryFile[]): Promise<StoryTopicsFile> {
  return loadByStoryId('story-topics.json', storyTopicsFileSchema, stories);
}

/** The hand-made breakdowns. A phrase that is not in its story is an error. */
export async function loadStoryBreakdowns(stories: StoryFile[]): Promise<StoryBreakdownsFile> {
  const name = 'story-breakdowns.json';
  const breakdowns = await loadByStoryId(name, storyBreakdownsFileSchema, stories);
  const problems = breakdownProblems(breakdowns, stories);
  if (problems.length > 0) throw new CurriculumError(problems.map((p) => `${name}: ${p}`));
  return breakdowns;
}
