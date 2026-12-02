import type { StorySummary } from '@engt/shared';
import { z } from 'zod';

/** Story id → when it was marked as read (ISO time). Kept in this browser only. */
export type ReadMarks = Record<string, string>;

const readMarksSchema = z.record(z.string(), z.string());

/** Parses the stored marks; anything unreadable counts as no marks. */
export function parseReadMarks(raw: string | null): ReadMarks {
  if (!raw) return {};
  try {
    const parsed = readMarksSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

export function setReadMark(marks: ReadMarks, id: string, read: boolean, now: Date): ReadMarks {
  const next = { ...marks };
  if (read) next[id] ??= now.toISOString();
  else delete next[id];
  return next;
}

/** The stories with `readAt` filled from the marks. */
export function withReadMarks<T extends Pick<StorySummary, 'id' | 'readAt'>>(
  stories: T[],
  marks: ReadMarks,
): T[] {
  return stories.map((s) => ({ ...s, readAt: marks[s.id] ?? null }));
}
