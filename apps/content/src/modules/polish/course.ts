import type { PolishCourse, PolishCourseFile } from '@engt/shared';
import { readPolish } from './reading.js';

type SourceLine = PolishCourseFile['words'][number]['items'][number]['line'];
type SourceTopic = PolishCourseFile['reading'][number];
type SourceGroup = PolishCourseFile['words'][number];

const withReading = (line: SourceLine) => ({ ...line, read: readPolish(line.pl) });

const topic = (t: SourceTopic) => ({
  ...t,
  blocks: t.blocks.map((block) =>
    block.kind === 'examples' ? { ...block, items: block.items.map(withReading) } : block,
  ),
});

const group = (g: SourceGroup) => ({
  ...g,
  items: g.items.map(({ line, example }) => ({
    line: withReading(line),
    ...(example ? { example: withReading(example) } : {}),
  })),
});

/** The Polish course for the site: every Polish line gets its reading in Russian letters. */
export function buildPolishCourse(file: PolishCourseFile): PolishCourse {
  return {
    plan: file.plan,
    reading: file.reading.map(topic),
    words: file.words.map(group),
    phrases: file.phrases.map(group),
    dialogues: file.dialogues.map((d) => ({
      ...d,
      lines: d.lines.map(({ who, line }) => ({ who, line: withReading(line) })),
    })),
    grammar: file.grammar.map(topic),
  };
}
