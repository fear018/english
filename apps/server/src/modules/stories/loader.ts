import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { storyFileSchema, type StoryFile } from '@engt/shared';
import { CurriculumError } from '../curriculum/loader.js';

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
