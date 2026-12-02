import type { GrammarListItem } from '@engt/shared';
import { useMemo, useState } from 'react';
import { useGrammar, useGrammarDetail } from '../../api/library';
import { ErrorMessage, PageHeader, Spinner } from '../../components/ui';
import { CefrTag, LibraryFilters, StoryCount, StoryRefs } from '../library/components';
import { filterEntries, type Presence } from '../library/filter';

const GRAMMAR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
type GrammarLevel = (typeof GRAMMAR_LEVELS)[number];

function GrammarRow({ item }: { item: GrammarListItem }) {
  const [open, setOpen] = useState(false);
  const detail = useGrammarDetail(item.code, open && item.storyCount > 0);
  return (
    <li className="border-b border-slate-100 last:border-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-start gap-3 px-4 py-2.5 text-left hover:bg-slate-50"
      >
        <CefrTag level={item.level} />
        <span className="min-w-0">
          <span className="font-medium">{item.name}</span>
          <span className="ml-2 text-xs text-slate-400">{item.category}</span>
          {item.register === 'formal' ? (
            <span
              className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-xs text-amber-700"
              title={item.spokenAlternative ?? 'Formal, written or British'}
            >
              formal
            </span>
          ) : null}
        </span>
        <span className="ml-auto shrink-0">
          <StoryCount count={item.storyCount} />
        </span>
      </button>
      {open ? (
        <div className="px-4 pb-4 pl-[3.75rem]">
          {item.register === 'formal' && item.spokenAlternative ? (
            <p className="mb-2 text-sm text-amber-700">In speech: {item.spokenAlternative}</p>
          ) : null}
          <StoryRefs
            isLoading={detail.isLoading}
            error={detail.error}
            stories={item.storyCount > 0 ? detail.data?.stories : []}
          />
        </div>
      ) : null}
    </li>
  );
}

/** The CEFR-J grammar profile by level, with the stories that use each item. */
export function GrammarPage() {
  const grammar = useGrammar();
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState<GrammarLevel | 'all'>('all');
  const [presence, setPresence] = useState<Presence>('all');

  const all = useMemo(() => grammar.data?.items ?? [], [grammar.data]);
  const list = useMemo(
    () =>
      filterEntries(all, { query, level, presence }, (i) => [
        i.name,
        i.category,
        i.spokenAlternative,
      ]),
    [all, query, level, presence],
  );
  const inStories = all.filter((i) => i.storyCount > 0).length;

  return (
    <>
      <PageHeader
        title="Grammar"
        subtitle={
          all.length > 0
            ? `The CEFR-J grammar profile: ${inStories} of ${all.length} items appear in the stories. Open one to see examples.`
            : 'The grammar profile and the stories that use each item.'
        }
      />
      <LibraryFilters
        query={query}
        onQuery={setQuery}
        placeholder="Search grammar (e.g. present perfect, would, passive)…"
        levels={GRAMMAR_LEVELS}
        level={level}
        onLevel={setLevel}
        presence={presence}
        onPresence={setPresence}
      />
      {grammar.isLoading ? <Spinner /> : null}
      {grammar.error ? <ErrorMessage error={grammar.error} /> : null}
      {grammar.data && all.length === 0 ? (
        <p className="text-sm text-slate-500">
          The grammar profile is missing from the site data: run pnpm static:export.
        </p>
      ) : null}
      <div className="space-y-6">
        {GRAMMAR_LEVELS.map((l) => {
          const items = list.filter((i) => i.level === l);
          if (items.length === 0) return null;
          return (
            <section key={l}>
              <h2 className="mb-2 flex items-center gap-2 font-semibold">
                <CefrTag level={l} /> {items.length} items
              </h2>
              <ul className="rounded-xl border border-slate-200 bg-white shadow-sm">
                {items.map((item) => (
                  <GrammarRow key={item.code} item={item} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
