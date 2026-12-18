import type { StoryLevel, StoryPriority, StorySummary, StoryTopic } from '@engt/shared';
import { Link } from 'react-router';
import { useStories } from '../../api/stories';
import { Button, Card, EmptyState, ErrorMessage, PageHeader, Spinner } from '../../components/ui';
import { buildReadingPath, isItStory, storyPath, type StoryCollection } from './path';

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

const PRIORITY_BADGE: Record<StoryPriority, { label: string; style: string; hint: string }> = {
  high: {
    label: 'High priority',
    style: 'bg-rose-100 text-rose-700',
    hint: 'Read first: common real-life situations and many useful new words',
  },
  medium: {
    label: 'Medium priority',
    style: 'bg-amber-100 text-amber-800',
    hint: 'Useful, but less urgent',
  },
  low: {
    label: 'Low priority',
    style: 'bg-slate-100 text-slate-600',
    hint: 'Read later: rarer situations, or words you meet in other stories',
  },
};

export function PriorityBadge({ priority }: { priority: StoryPriority }) {
  const badge = PRIORITY_BADGE[priority];
  return (
    <span
      title={badge.hint}
      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${badge.style}`}
    >
      {badge.label}
    </span>
  );
}

const TOPIC_LABEL: Record<StoryTopic, string> = {
  work: 'Work',
  business: 'Business',
  money: 'Money & shopping',
  technology: 'Technology',
  learning: 'Learning',
  communication: 'Communication',
  life: 'Life & choices',
  habits: 'Habits & time',
  health: 'Health',
  family: 'Family',
  people: 'Friends & neighbors',
  childhood: 'Childhood',
  home: 'Home & city',
  food: 'Food',
  things: 'Things & gifts',
  travel: 'Travel',
  leisure: 'Free time',
  art: 'Art & culture',
  sports: 'Sports',
  holidays: 'Holidays & parties',
  nature: 'Nature & animals',
  media: 'News & media',
  society: 'Society',
};

/** What the story is about; nothing when the story has no topic yet. */
export function TopicBadge({ topic }: { topic: StoryTopic | null }) {
  if (!topic) return null;
  return (
    <span className="shrink-0 rounded-full bg-teal-100 px-2 py-0.5 text-xs font-semibold text-teal-800">
      {TOPIC_LABEL[topic]}
    </span>
  );
}

/** Marks the stories about working in IT. */
export function ItBadge({ story }: { story: Pick<StorySummary, 'unitId'> }) {
  if (!isItStory(story)) return null;
  return (
    <span className="shrink-0 rounded-full bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white">
      IT
    </span>
  );
}

function StoryCard({ story }: { story: StorySummary }) {
  return (
    <Link to={storyPath(story)} className="block">
      <Card className="h-full transition-colors hover:border-indigo-300">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <LevelBadge level={story.level} />
          <PriorityBadge priority={story.priority} />
          <ItBadge story={story} />
          <TopicBadge topic={story.topic} />
          {story.readAt ? <span className="ml-auto shrink-0 text-emerald-700">read ✓</span> : null}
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

const COLLECTION_TEXT: Record<
  StoryCollection,
  { title: string; subtitle: string; howToRead: string }
> = {
  storytelling: {
    title: 'Storytelling',
    subtitle:
      'Short first-person talks about work, moving, money, people and habits, told the way you would tell them yourself. Tap any word to see it in Russian.',
    howToRead:
      'Read one, then close it and tell the same kind of story about your own life out loud. Start with B1, then go to B2 and C1. Mark a talk as read at the end of it.',
  },
  everyday: {
    title: 'Stories',
    subtitle:
      'Short stories about everyday life and work in IT, with the Oxford 5000 words. Tap any word to see it in Russian.',
    howToRead:
      'Go step by step: B1 first, then B2, then C1. Inside each step the most useful stories come first: likely real-life situations and words you have not met yet. The IT stories are one continuing story, so read them in order. Mark a story as read at the end of it.',
  },
};

/**
 * Graded reading stories of one collection as a path, level by level (see `buildReadingPath`).
 * "Next up" is the first story not marked as read.
 */
export function StoriesPage({ collection }: { collection: StoryCollection }) {
  const stories = useStories();
  const path = buildReadingPath(stories.data?.stories ?? [], collection);
  const text = COLLECTION_TEXT[collection];

  return (
    <>
      <PageHeader title={text.title} subtitle={text.subtitle} />
      {stories.isLoading ? <Spinner /> : null}
      {stories.error ? <ErrorMessage error={stories.error} /> : null}
      {stories.data && path.steps.length === 0 ? (
        <EmptyState title="No stories yet">
          Generate some with pnpm stories:generate, then run pnpm static:export.
        </EmptyState>
      ) : null}

      {path.next ? (
        <Card className="mb-6 border-indigo-200 bg-indigo-50/50">
          <div className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
            Next up · Step {path.nextStep}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <LevelBadge level={path.next.level} />
            <PriorityBadge priority={path.next.priority} />
            <ItBadge story={path.next} />
            <TopicBadge topic={path.next.topic} />
            <h2 className="text-lg font-semibold">{path.next.title}</h2>
          </div>
          <p className="mt-1 text-sm text-slate-600">{path.next.summary}</p>
          <Link to={storyPath(path.next)} className="mt-3 inline-block">
            <Button>Read it</Button>
          </Link>
        </Card>
      ) : path.steps.length > 0 ? (
        <Card className="mb-6 text-sm text-emerald-700">
          You read every story. Nice work! Pick any one to read again.
        </Card>
      ) : null}

      {path.steps.length > 0 ? (
        <p className="mb-4 text-sm text-slate-500">{text.howToRead}</p>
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
                    step.read === step.stories.length ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  {step.read} / {step.stories.length} read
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
