import { Link, useNavigate, useParams } from 'react-router';
import { useRetellStory, useStory } from '../../api/stories';
import { Button, Card, ErrorMessage, PageHeader, Spinner } from '../../components/ui';
import { LevelBadge } from './StoriesPage';
import { StoryText } from './StoryText';

/** Read a story (tap a word or select text to see it in Russian), then retell it. */
export function StoryReaderPage() {
  const { storyId } = useParams();
  const story = useStory(storyId);
  const retell = useRetellStory();
  const navigate = useNavigate();
  async function startRetell() {
    if (!storyId) return;
    const session = await retell.mutateAsync(storyId);
    void navigate(`/practice/${session.id}`);
  }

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

      <Card className="mt-6">
        <h2 className="font-semibold">Now retell it out loud</h2>
        <p className="mt-1 text-sm text-slate-500">
          Tell the story in your own words for a minute or two, using some of the new words. Then we
          chat about it a bit.
        </p>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-slate-700">
          {data.retellPoints.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ol>
        <div className="mt-4">
          <Button onClick={() => void startRetell()} disabled={retell.isPending}>
            {retell.isPending ? 'Starting…' : 'Retell this story'}
          </Button>
          {retell.error ? <ErrorMessage error={retell.error} /> : null}
        </div>
      </Card>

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
