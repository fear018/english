import type { LibraryStoryRef } from '@engt/shared';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ErrorMessage, Spinner } from '../../components/ui';
import { LevelBadge } from '../stories/StoriesPage';
import { highlightParts, type Presence } from './filter';

const CEFR_STYLE: Record<string, string> = {
  A1: 'bg-emerald-50 text-emerald-700',
  A2: 'bg-teal-50 text-teal-700',
  B1: 'bg-sky-50 text-sky-700',
  B2: 'bg-indigo-50 text-indigo-700',
  C1: 'bg-violet-50 text-violet-700',
  C2: 'bg-fuchsia-50 text-fuchsia-700',
};

export function CefrTag({ level }: { level: string }) {
  return (
    <span
      className={`inline-block w-8 rounded px-1 py-0.5 text-center text-xs font-semibold ${
        CEFR_STYLE[level] ?? 'bg-slate-100 text-slate-600'
      }`}
    >
      {level}
    </span>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-3 py-1 text-sm ${
        active ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
      }`}
    >
      {children}
    </button>
  );
}

/** Search box, level chips and the "in stories" filter shared by Words and Grammar. */
export function LibraryFilters<L extends string>({
  query,
  onQuery,
  placeholder,
  levels,
  level,
  onLevel,
  presence,
  onPresence,
}: {
  query: string;
  onQuery: (value: string) => void;
  placeholder: string;
  levels: readonly L[];
  level: L | 'all';
  onLevel: (value: L | 'all') => void;
  presence: Presence;
  onPresence: (value: Presence) => void;
}) {
  return (
    <div className="mb-5 space-y-3">
      <input
        type="search"
        value={query}
        onChange={(event) => onQuery(event.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm outline-none focus:border-indigo-400"
      />
      <div className="flex flex-wrap items-center gap-2">
        <Chip active={level === 'all'} onClick={() => onLevel('all')}>
          All levels
        </Chip>
        {levels.map((l) => (
          <Chip key={l} active={level === l} onClick={() => onLevel(l)}>
            {l}
          </Chip>
        ))}
        <span className="mx-2 h-5 w-px bg-slate-200" />
        <Chip active={presence === 'all'} onClick={() => onPresence('all')}>
          All
        </Chip>
        <Chip active={presence === 'in'} onClick={() => onPresence('in')}>
          In stories
        </Chip>
        <Chip active={presence === 'missing'} onClick={() => onPresence('missing')}>
          Not in stories
        </Chip>
      </div>
    </div>
  );
}

/** "12 stories" / "no stories" label. */
export function StoryCount({ count }: { count: number }) {
  return (
    <span className={`text-sm ${count > 0 ? 'text-slate-600' : 'text-slate-400'}`}>
      {count > 0 ? `${count} ${count === 1 ? 'story' : 'stories'}` : 'not in stories'}
    </span>
  );
}

/** Stories with the example sentence (highlighted part in bold) and, for words, its Russian. */
export function StoryRefs({
  isLoading,
  error,
  stories,
}: {
  isLoading: boolean;
  error: Error | null;
  stories: LibraryStoryRef[] | undefined;
}) {
  if (isLoading) return <Spinner />;
  if (error) return <ErrorMessage error={error} />;
  if (!stories || stories.length === 0) {
    return <p className="text-sm text-slate-400">Not in any story yet.</p>;
  }
  return (
    <ul className="space-y-3">
      {stories.map((story) => {
        const parts = highlightParts(story.sentence, story.highlight);
        return (
          <li key={story.id} className="text-sm">
            <div className="flex items-center gap-2">
              <LevelBadge level={story.level} />
              <Link
                to={`/stories/${story.id}`}
                className="font-medium text-indigo-700 hover:underline"
              >
                {story.title}
              </Link>
              {story.ru ? <span className="text-slate-500">— {story.ru}</span> : null}
            </div>
            <p className="mt-1 text-slate-600">
              {parts.before}
              {parts.match ? <b className="text-slate-900">{parts.match}</b> : null}
              {parts.after}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

/** How many entries a list shows before "Show more". */
export const PAGE_SIZE = 100;
