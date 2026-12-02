import { STATIC_PATHS, storyDetailSchema, storyListResponseSchema } from '@engt/shared';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import {
  parseReadMarks,
  setReadMark,
  withReadMarks,
  type ReadMarks,
} from '../features/stories/read-marks';
import { loadData } from './data';

/* ---------- "Read" marks: kept in this browser (localStorage) ---------- */

const READ_MARKS_KEY = 'engt.readMarks';
const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedMarks: ReadMarks = {};

function storedRaw(): string | null {
  try {
    return localStorage.getItem(READ_MARKS_KEY);
  } catch {
    return null;
  }
}

function snapshot(): ReadMarks {
  const raw = storedRaw();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedMarks = parseReadMarks(raw);
  }
  return cachedMarks;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

function useReadMarks(): ReadMarks {
  return useSyncExternalStore(subscribe, snapshot, () => cachedMarks);
}

/** Marks a story as read or unread in this browser. */
export function useMarkRead(storyId: string) {
  const mark = useCallback(
    (read: boolean) => {
      const next = setReadMark(snapshot(), storyId, read, new Date());
      try {
        localStorage.setItem(READ_MARKS_KEY, JSON.stringify(next));
      } catch {
        // Storage blocked (private mode): the mark lasts only until the page reloads.
        cachedRaw = JSON.stringify(next);
        cachedMarks = next;
      }
      for (const listener of listeners) listener();
    },
    [storyId],
  );
  return { mark };
}

/* ---------- Stories ---------- */

export function useStories() {
  const marks = useReadMarks();
  const query = useQuery({
    queryKey: ['stories'],
    queryFn: ({ signal }) => loadData(STATIC_PATHS.stories, storyListResponseSchema, signal),
  });
  const data = useMemo(
    () => (query.data ? { stories: withReadMarks(query.data.stories, marks) } : undefined),
    [query.data, marks],
  );
  return { ...query, data };
}

export function useStory(id: string | null | undefined) {
  const marks = useReadMarks();
  const query = useQuery({
    queryKey: ['stories', id],
    enabled: Boolean(id),
    queryFn: ({ signal }) => loadData(STATIC_PATHS.story(id ?? ''), storyDetailSchema, signal),
  });
  const data = useMemo(
    () => (query.data ? { ...query.data, readAt: marks[query.data.id] ?? null } : undefined),
    [query.data, marks],
  );
  return { ...query, data };
}
