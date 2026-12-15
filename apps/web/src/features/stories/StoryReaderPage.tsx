import { Link, Navigate, useLocation, useParams } from 'react-router';
import { useMarkRead, useStory } from '../../api/stories';
import { Button, Card, ErrorMessage, PageHeader, Spinner } from '../../components/ui';
import { COLLECTION_PATH, storyCollection, storyPath } from './path';
import { LevelBadge, PriorityBadge } from './StoriesPage';
import { StoryText } from './StoryText';

function MarkRead({
  storyId,
  readAt,
  listPath,
}: {
  storyId: string;
  readAt: string | null;
  listPath: string;
}) {
  const mark = useMarkRead(storyId);
  return (
    <Card className="mt-6 flex items-center gap-4">
      {readAt ? (
        <>
          <span className="font-medium text-emerald-700">Read ✓</span>
          <Link to={listPath}>
            <Button>Next story</Button>
          </Link>
          <Button variant="ghost" onClick={() => mark.mark(false)}>
            Mark as unread
          </Button>
        </>
      ) : (
        <>
          <span className="text-slate-600">Finished reading?</span>
          <Button onClick={() => mark.mark(true)}>Mark as read</Button>
        </>
      )}
    </Card>
  );
}

/** Read a story: tap a word or select text to see it in Russian, then mark it as read. */
export function StoryReaderPage() {
  const { storyId } = useParams();
  const { pathname } = useLocation();
  const story = useStory(storyId);

  if (story.isLoading) return <Spinner />;
  if (story.error) return <ErrorMessage error={story.error} />;
  const data = story.data;
  if (!data) return null;
  // Links from Words and Grammar only know the story id: open the story under its own tab.
  const ownPath = storyPath(data);
  if (pathname !== ownPath) return <Navigate to={ownPath} replace />;
  const listPath = COLLECTION_PATH[storyCollection(data)];

  return (
    <div>
      <PageHeader
        title={data.title}
        subtitle={`${data.unitTitle} · ${data.wordCount} words`}
        actions={
          <Link to={listPath}>
            <Button variant="secondary">All stories</Button>
          </Link>
        }
      />
      <div className="mb-4 flex items-center gap-3 text-sm text-slate-500">
        <LevelBadge level={data.level} />
        <PriorityBadge priority={data.priority} />
        {data.translation ? (
          <span>Tap a word to see it in Russian. Select a sentence to translate it.</span>
        ) : null}
      </div>
      <Card>
        <StoryText paragraphs={data.paragraphs} translation={data.translation} />
      </Card>

      <MarkRead storyId={data.id} readAt={data.readAt} listPath={listPath} />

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
