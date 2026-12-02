import { createHash } from 'node:crypto';
import { splitSentences, type StoryGrammarFile } from '@engt/shared';
import type { StoryGrammarInput, StoryGrammarOutput } from '../../prompts/story-grammar.js';

function normalizeQuotes(text: string): string {
  return text.replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
}

/** Hash of a story's text; a grammar file made for another text is stale. */
export function storyTextHash(paragraphs: string[]): string {
  return createHash('sha256').update(paragraphs.join('\n')).digest('hex').slice(0, 16);
}

/** All sentences of the story in order (1-based numbers in the prompt). */
export function numberedSentences(paragraphs: string[]): string[] {
  return paragraphs.flatMap(splitSentences);
}

export function grammarRequest(
  title: string,
  paragraphs: string[],
  items: StoryGrammarInput['items'],
): StoryGrammarInput {
  return { title, sentences: numberedSentences(paragraphs), items };
}

/**
 * Turns the model output into the stored file: known codes only, each once, with the sentence it
 * pointed at and the words that show the structure. Entries with an unknown code, a wrong
 * sentence number or evidence that is not in the sentence are dropped.
 */
export function assembleGrammar(
  story: { id: string; paragraphs: string[] },
  output: StoryGrammarOutput,
  knownCodes: Set<string>,
): StoryGrammarFile {
  const sentences = numberedSentences(story.paragraphs);
  const seen = new Set<string>();
  const items: StoryGrammarFile['items'] = [];
  for (const entry of output.items) {
    const code = entry.code.trim();
    const sentence = sentences[entry.s - 1];
    const match = entry.w.trim();
    if (!knownCodes.has(code) || !sentence || !match || seen.has(code)) continue;
    // The evidence must be words of that sentence; otherwise the model pointed at the wrong one.
    if (!normalizeQuotes(sentence).toLowerCase().includes(normalizeQuotes(match).toLowerCase()))
      continue;
    seen.add(code);
    items.push({ code, sentence, match });
  }
  return { id: story.id, text_hash: storyTextHash(story.paragraphs), items };
}
