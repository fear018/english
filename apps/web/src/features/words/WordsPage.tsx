import type { WordListItem } from '@engt/shared';
import { useMemo, useState } from 'react';
import { useWordDetail, useWords } from '../../api/library';
import { Button, ErrorMessage, PageHeader, Spinner } from '../../components/ui';
import { CefrTag, LibraryFilters, PAGE_SIZE, StoryCount, StoryRefs } from '../library/components';
import { filterEntries, type Presence } from '../library/filter';

const WORD_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'] as const;
type WordLevel = (typeof WORD_LEVELS)[number];

function WordRow({ word }: { word: WordListItem }) {
  const [open, setOpen] = useState(false);
  const detail = useWordDetail(word.word, open && word.storyCount > 0);
  return (
    <li className="border-b border-slate-100 last:border-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50"
      >
        <CefrTag level={word.level} />
        <span className="font-semibold">{word.word}</span>
        {word.pos.length > 0 ? (
          <span className="text-xs text-slate-400">{word.pos.join(', ')}</span>
        ) : null}
        {word.ru ? <span className="truncate text-sm text-slate-500">{word.ru}</span> : null}
        <span className="ml-auto shrink-0">
          <StoryCount count={word.storyCount} />
        </span>
      </button>
      {open ? (
        <div className="px-4 pb-4 pl-[3.75rem]">
          <StoryRefs
            isLoading={detail.isLoading}
            error={detail.error}
            stories={word.storyCount > 0 ? detail.data?.stories : []}
          />
        </div>
      ) : null}
    </li>
  );
}

/** The Oxford 5000 with the stories each word appears in. */
export function WordsPage() {
  const words = useWords();
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState<WordLevel | 'all'>('all');
  const [presence, setPresence] = useState<Presence>('all');
  const [limit, setLimit] = useState(PAGE_SIZE);

  const all = useMemo(() => words.data?.words ?? [], [words.data]);
  const list = useMemo(
    () => filterEntries(all, { query, level, presence }, (w) => [w.word, w.ru]),
    [all, query, level, presence],
  );
  const inStories = all.filter((w) => w.storyCount > 0).length;
  const reset =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setLimit(PAGE_SIZE);
    };

  return (
    <>
      <PageHeader
        title="Words"
        subtitle={
          all.length > 0
            ? `The Oxford 5000: ${inStories.toLocaleString()} of ${all.length.toLocaleString()} words appear in the stories. Open a word to see where.`
            : 'The Oxford 5000 and the stories they appear in.'
        }
      />
      <LibraryFilters
        query={query}
        onQuery={reset(setQuery)}
        placeholder="Search a word or its translation…"
        levels={WORD_LEVELS}
        level={level}
        onLevel={reset(setLevel)}
        presence={presence}
        onPresence={reset(setPresence)}
      />
      {words.isLoading ? <Spinner /> : null}
      {words.error ? <ErrorMessage error={words.error} /> : null}
      {words.data && all.length === 0 ? (
        <p className="text-sm text-slate-500">
          The Oxford list is not loaded yet: run pnpm profiles:import, then pnpm curriculum:sync.
        </p>
      ) : null}
      {all.length > 0 ? (
        <>
          <div className="mb-2 text-sm text-slate-500">{list.length.toLocaleString()} words</div>
          <ul className="rounded-xl border border-slate-200 bg-white shadow-sm">
            {list.slice(0, limit).map((word) => (
              <WordRow key={word.word} word={word} />
            ))}
          </ul>
          {list.length > limit ? (
            <div className="mt-4 text-center">
              <Button variant="secondary" onClick={() => setLimit((n) => n + PAGE_SIZE * 3)}>
                Show more
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
    </>
  );
}
