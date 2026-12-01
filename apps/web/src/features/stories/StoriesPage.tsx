import type { StoryLevel, StorySummary } from '@engt/shared';
import { Link } from 'react-router';
import { useStories } from '../../api/stories';
import { Button, Card, EmptyState, ErrorMessage, PageHeader, Spinner } from '../../components/ui';
import { buildReadingPath } from './path';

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

function StoryCard({ story }: { story: StorySummary }) {
  return (
    <Link to={`/stories/${story.id}`} className="block">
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
  );
}

/**
 * Graded reading stories as a path: B1, then B2, then C1; inside each level the topics follow
 * the speaking units. Read a story, then retell it out loud.
 */
export function StoriesPage() {
  const stories = useStories();
  const path = buildReadingPath(stories.data?.stories ?? []);

  return (
    <>
      <PageHeader
        title="Stories"
        subtitle="Short everyday stories with the Oxford 5000 words. Read one, then retell it out loud."
      />
      {stories.isLoading ? <Spinner /> : null}
      {stories.error ? <ErrorMessage error={stories.error} /> : null}
      {stories.data && stories.data.stories.length === 0 ? (
        <EmptyState title="No stories yet">
          Generate some with pnpm stories:generate, then run pnpm curriculum:sync.
        </EmptyState>
      ) : null}

      {path.next ? (
        <Card className="mb-6 border-indigo-200 bg-indigo-50/50">
          <div className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
            Next up · Step {path.nextStep}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <LevelBadge level={path.next.level} />
            <h2 className="text-lg font-semibold">{path.next.title}</h2>
          </div>
          <p className="mt-1 text-sm text-slate-600">{path.next.summary}</p>
          <Link to={`/stories/${path.next.id}`} className="mt-3 inline-block">
            <Button>Read it</Button>
          </Link>
        </Card>
      ) : stories.data && stories.data.stories.length > 0 ? (
        <Card className="mb-6 text-sm text-emerald-700">
          You retold every story. Nice work! Pick any one to go again.
        </Card>
      ) : null}

      {path.steps.length > 0 ? (
        <p className="mb-4 text-sm text-slate-500">
          Go step by step: B1 first, then B2, then C1. Inside each level the topics follow your
          speaking units. A story counts as done once you retell it.
        </p>
      ) : null}

      <div className="space-y-3">
        {path.steps.map((step) => (
          <section
            key={step.number}
            className="rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <details open={step.number === path.nextStep}>
              <summary className="flex cursor-pointer items-center gap-3 px-5 py-4">
                <span className="w-14 text-sm font-semibold text-slate-400">
                  Step {step.number}
                </span>
                <LevelBadge level={step.level} />
                <span className="font-semibold">{step.block}</span>
                <span
                  className={`ml-auto text-sm ${
                    step.retold === step.stories.length ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  {step.retold} / {step.stories.length} retold
                </span>
              </summary>
              <div className="grid grid-cols-2 gap-4 px-5 pb-5">
                {step.stories.map((story) => (
                  <StoryCard key={story.id} story={story} />
                ))}
              </div>
            </details>
          </section>
        ))}
      </div>
    </>
  );
}
