import type { StoryBreakdownsFile, StoryFile } from '@engt/shared';

/** Breakdown phrases that are not in the text of their story, as problem messages. */
export function breakdownProblems(
  breakdowns: StoryBreakdownsFile,
  stories: Pick<StoryFile, 'id' | 'paragraphs'>[],
): string[] {
  return stories.flatMap((story) =>
    (breakdowns[story.id]?.parts ?? [])
      .flatMap((part) => part.phrases)
      .filter((phrase) => !story.paragraphs.some((p) => p.includes(phrase.text)))
      .map((phrase) => `"${story.id}" does not contain "${phrase.text}"`),
  );
}
