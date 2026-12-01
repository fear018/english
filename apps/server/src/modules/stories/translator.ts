import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { StoryFile, StoryTranslation, StoryTranslationFile } from '@engt/shared';
import { storyTranslatePrompt } from '../../prompts/story-translate.js';
import { runJsonPrompt } from '../../prompts/types.js';
import type { LlmClient } from '../../providers/llm/index.js';
import { DEFAULT_TRANSLATIONS_DIR } from './loader.js';
import { assembleTranslation, TranslationIncomplete, translationRequest } from './translation.js';

/** Translates a story for the reader (one model call, one retry when sentences are missing). */
export async function translateStory(
  llm: LlmClient,
  story: Pick<StoryFile, 'title' | 'paragraphs'>,
): Promise<StoryTranslation> {
  const request = translationRequest(story.title, story.paragraphs);
  for (let attempt = 1; ; attempt++) {
    const output = await runJsonPrompt(llm, storyTranslatePrompt, request);
    try {
      return assembleTranslation(story.paragraphs, output);
    } catch (error) {
      if (!(error instanceof TranslationIncomplete) || attempt >= 2) throw error;
    }
  }
}

/** Writes `<dir>/<story id>.json`. */
export async function writeTranslation(
  id: string,
  paragraphs: StoryTranslation,
  dir: string = DEFAULT_TRANSLATIONS_DIR,
): Promise<void> {
  await mkdir(dir, { recursive: true });
  const file: StoryTranslationFile = { id, paragraphs };
  await writeFile(join(dir, `${id}.json`), `${JSON.stringify(file, null, 1)}\n`);
}

/** Counts for logs: sentences and translated words. */
export function translationStats(translation: StoryTranslation): {
  sentences: number;
  words: number;
} {
  const sentences = translation.flat();
  return {
    sentences: sentences.length,
    words: sentences.reduce((sum, s) => sum + Object.keys(s.words).length, 0),
  };
}
