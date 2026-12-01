import { Link, useParams } from 'react-router';
import { useMarkRead, useStory } from '../../api/stories';
import { Button, Card, ErrorMessage, PageHeader, Spinner } from '../../components/ui';
import { LevelBadge } from './StoriesPage';
import { StoryText } from './StoryText';

function MarkRead({ storyId, readAt }: { storyId: string; readAt: string | null }) {
  const mark = useMarkRead(storyId);
  return (
    <Card className="mt-6 flex items-center gap-4">
      {readAt ? (
        <>
          <span className="font-medium text-emerald-700">Read ✓</span>
          <Link to="/stories">
            <Button>Next story</Button>
          </Link>
          <Button
            variant="ghost"
            disabled={mark.isPending}
            onClick={() => mark.mutate({ read: false })}
          >
            Mark as unread
          </Button>
        </>
      ) : (
        <>
          <span className="text-slate-600">Finished reading?</span>
          <Button disabled={mark.isPending} onClick={() => mark.mutate({ read: true })}>
            Mark as read
          </Button>
        </>
      )}
      {mark.error ? <ErrorMessage error={mark.error} /> : null}
    </Card>
  );
}

/** Read a story: tap a word or select text to see it in Russian, then mark it as read. */
export function StoryReaderPage() {
  const { storyId } = useParams();
  const story = useStory(storyId);

  if (story.isLoading) return <Spinner />;
  if (story.error) return <ErrorMessage error={story.error} />;
  const data = story.data;
  if (!data) return null;

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={data.title}
        subtitle={`${data.unitTitle} · ${data.wordCount} words`}
        actions={
          <Link to="/stories">
            <Button variant="secondary">All stories</Button>
          </Link>
        }
      />
      <div className="mb-4 flex items-center gap-3 text-sm text-slate-500">
        <LevelBadge level={data.level} />
        {data.translation ? (
          <span>Tap a word to see it in Russian. Select a sentence to translate it.</span>
        ) : null}
      </div>
      <Card>
        <StoryText paragraphs={data.paragraphs} translation={data.translation} />
      </Card>

      <MarkRead storyId={data.id} readAt={data.readAt} />

      {data.glossary.length > 0 ? (
        <Card className="mt-6">
          <details>
            <summary className="cursor-pointer font-semibold">
              Key words in this story ({data.glossary.length})
            </summary>
            <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
              {data.glossary.map((g) => (
                <li key={g.lemma} className="flex justify-between gap-3">
                  <span>
                    <b>{g.lemma}</b> <span className="text-slate-500">— {g.ru}</span>
                  </span>
                  {g.level ? <span className="text-xs text-slate-400">{g.level}</span> : null}
                </li>
              ))}
            </ul>
          </details>
        </Card>
      ) : null}
    </div>
  );
}
