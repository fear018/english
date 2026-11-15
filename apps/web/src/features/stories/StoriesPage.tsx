import { STORY_LEVELS, type StoryLevel } from '@engt/shared';
import { useState } from 'react';
import { Link } from 'react-router';
import { useStories } from '../../api/stories';
import { Card, EmptyState, ErrorMessage, PageHeader, Spinner } from '../../components/ui';

const LEVEL_STYLE: Record<StoryLevel, string> = {
  A2: 'bg-emerald-100 text-emerald-700',
  B1: 'bg-sky-100 text-sky-700',
  B2: 'bg-indigo-100 text-indigo-700',
  C1: 'bg-violet-100 text-violet-700',
};

export function LevelBadge({ level }: { level: StoryLevel }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${LEVEL_STYLE[level]}`}>
      {level}
    </span>
  );
}

/** Graded reading stories: read with tap-to-translate, then retell out loud. */
export function StoriesPage() {
  const stories = useStories();
  const [level, setLevel] = useState<StoryLevel | 'all'>('all');
  const list = (stories.data?.stories ?? []).filter((s) => level === 'all' || s.level === level);
  const levels = STORY_LEVELS.filter((l) => stories.data?.stories.some((s) => s.level === l));

  return (
    <>
      <PageHeader
        title="Stories"
        subtitle="Short everyday stories with the Oxford 5000 words. Tap any word to translate it, then retell the story out loud."
      />
      {stories.isLoading ? <Spinner /> : null}
      {stories.error ? <ErrorMessage error={stories.error} /> : null}
      {stories.data && stories.data.stories.length === 0 ? (
        <EmptyState title="No stories yet">
          Generate some with pnpm stories:generate, then run pnpm curriculum:sync.
        </EmptyState>
      ) : null}
      {levels.length > 1 ? (
        <div className="mb-4 flex gap-2">
          {(['all', ...levels] as const).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLevel(l)}
              className={`rounded-full px-3 py-1 text-sm ${
                level === l ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {l === 'all' ? 'All' : l}
            </button>
          ))}
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-4">
        {list.map((story) => (
          <Link key={story.id} to={`/stories/${story.id}`} className="block">
            <Card className="h-full transition-colors hover:border-indigo-300">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <LevelBadge level={story.level} />
                <span>{story.unitTitle}</span>
                {story.retells > 0 ? (
                  <span className="ml-auto text-emerald-700">retold ×{story.retells}</span>
                ) : null}
              </div>
              <h2 className="mt-2 text-lg font-semibold">{story.title}</h2>
              <p className="mt-1 text-sm text-slate-500">{story.summary}</p>
              <div className="mt-3 text-xs text-slate-400">
                {story.wordCount} words · {story.glossaryCount} key words
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
