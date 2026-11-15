import type { StoryDetail } from '@engt/shared';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useAddStoryWord, useRetellStory, useStory, useTranslate } from '../../api/stories';
import { Button, Card, ErrorMessage, PageHeader, Spinner } from '../../components/ui';
import { segmentParagraph, sentenceAt } from './reader';
import { LevelBadge } from './StoriesPage';

interface Lookup {
  text: string;
  context: string;
  /** Viewport position of the tapped word. */
  x: number;
  y: number;
  /** Glossary entry: shown instantly, no request. */
  gloss: StoryDetail['glossary'][number] | null;
}

function TranslationPopover({
  storyId,
  lookup,
  onClose,
}: {
  storyId: string;
  lookup: Lookup;
  onClose: () => void;
}) {
  const translate = useTranslate();
  const add = useAddStoryWord();
  const { mutate } = translate;
  useEffect(() => {
    if (!lookup.gloss) mutate({ text: lookup.text, context: lookup.context });
  }, [lookup, mutate]);

  const result = lookup.gloss
    ? {
        lemma: lookup.gloss.lemma,
        meaning: lookup.gloss.meaning,
        ru: lookup.gloss.ru,
        level: lookup.gloss.level,
      }
    : (translate.data ?? null);
  const left = Math.max(12, Math.min(lookup.x - 140, window.innerWidth - 300));
  const top = lookup.y + 10;

  return (
    <div
      role="dialog"
      className="fixed z-50 w-72 rounded-xl border border-slate-200 bg-white p-4 shadow-lg"
      style={{ left, top }}
      onMouseDown={(event) => event.stopPropagation()}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="font-semibold">{result?.lemma ?? lookup.text}</div>
        <div className="flex items-center gap-2">
          {result?.level ? (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
              {result.level}
            </span>
          ) : null}
          <button
            type="button"
            className="text-slate-400 hover:text-slate-700"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </div>
      </div>
      {result ? (
        <>
          <div className="mt-1 text-lg text-indigo-700">{result.ru}</div>
          <div className="mt-1 text-sm text-slate-600">{result.meaning}</div>
          <div className="mt-3">
            {add.data ? (
              <span className="text-sm text-emerald-700">
                {add.data.added > 0 ? 'Added to review ✓' : 'Already in review'}
              </span>
            ) : (
              <Button
                variant="secondary"
                className="px-3 py-1"
                disabled={add.isPending}
                onClick={() =>
                  add.mutate({
                    storyId,
                    lemma: result.lemma,
                    meaning: result.meaning,
                    ru: result.ru,
                    example: lookup.context,
                  })
                }
              >
                Add to review
              </Button>
            )}
          </div>
        </>
      ) : translate.error ? (
        <div className="mt-2 text-sm text-red-600">Could not translate. Try again.</div>
      ) : (
        <div className="mt-2 flex items-center gap-2 text-sm text-slate-500">
          <Spinner /> Translating…
        </div>
      )}
    </div>
  );
}

function Paragraph({
  text,
  story,
  onLookup,
}: {
  text: string;
  story: StoryDetail;
  onLookup: (lookup: Lookup) => void;
}) {
  const segments = segmentParagraph(
    text,
    story.glossary.map((g) => g.text),
  );
  const open = (
    event: MouseEvent<HTMLElement>,
    word: string,
    start: number,
    gloss: number | null,
  ) => {
    if (window.getSelection()?.toString().trim()) return;
    const rect = event.currentTarget.getBoundingClientRect();
    onLookup({
      text: word,
      context: sentenceAt(text, start),
      x: rect.left + rect.width / 2,
      y: rect.bottom,
      gloss: gloss === null ? null : (story.glossary[gloss] ?? null),
    });
  };
  return (
    <p data-paragraph={text} className="leading-8">
      {segments.map((segment, index) => {
        if (segment.kind === 'text') return <span key={index}>{segment.text}</span>;
        const isGloss = segment.kind === 'gloss';
        return (
          <span
            key={index}
            role="button"
            tabIndex={-1}
            onClick={(event) =>
              open(event, segment.text, segment.start, isGloss ? segment.gloss : null)
            }
            className={`cursor-pointer rounded px-0.5 hover:bg-indigo-50 ${
              isGloss ? 'underline decoration-indigo-300 decoration-dotted underline-offset-4' : ''
            }`}
          >
            {segment.text}
          </span>
        );
      })}
    </p>
  );
}

/** Read a story: tap a word (or select a phrase) to translate it in context, then retell it. */
export function StoryReaderPage() {
  const { storyId } = useParams();
  const story = useStory(storyId);
  const retell = useRetellStory();
  const navigate = useNavigate();
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const articleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = () => setLookup(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', close);
    window.addEventListener('scroll', close, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', close);
      window.removeEventListener('scroll', close);
    };
  }, []);

  /** A selected phrase (several words) is translated as a whole. */
  function onMouseUp() {
    const selection = window.getSelection();
    const text = selection?.toString().replace(/\s+/g, ' ').trim() ?? '';
    if (!selection || !text || text.length > 80 || selection.rangeCount === 0) return;
    const node = selection.anchorNode?.parentElement?.closest('[data-paragraph]');
    if (!node || !articleRef.current?.contains(node)) return;
    const paragraph = node.getAttribute('data-paragraph') ?? '';
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    const offset = Math.max(0, paragraph.toLowerCase().indexOf(text.toLowerCase()));
    setLookup({
      text,
      context: sentenceAt(paragraph, offset),
      x: rect.left + rect.width / 2,
      y: rect.bottom,
      gloss: null,
    });
  }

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
        <span>Tap a word to translate it. Select several words to translate a phrase.</span>
      </div>
      <Card>
        <div
          ref={articleRef}
          onMouseUp={onMouseUp}
          className="space-y-4 text-[17px] text-slate-800"
        >
          {data.paragraphs.map((paragraph, index) => (
            <Paragraph key={index} text={paragraph} story={data} onLookup={setLookup} />
          ))}
        </div>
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

      {lookup && storyId ? (
        <TranslationPopover
          key={`${lookup.text}|${lookup.context}`}
          storyId={storyId}
          lookup={lookup}
          onClose={() => setLookup(null)}
        />
      ) : null}
    </div>
  );
}
