import type { SessionReport } from '@engt/shared';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useAddWords, useSessionReport } from '../../api/review';
import { Button, Card, ErrorMessage, PageHeader, Spinner } from '../../components/ui';

function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg bg-slate-50 px-4 py-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {hint ? <div className="text-xs text-slate-400">{hint}</div> : null}
    </div>
  );
}

function MetricsRow({ report }: { report: SessionReport }) {
  const m = report.metrics;
  if (!m) return <Card>Computing metrics…</Card>;
  return (
    <div className="grid grid-cols-4 gap-3">
      <Stat label="Speaking time" value={formatDuration(m.speakingMs)} hint={`${m.words} words`} />
      <Stat
        label="Words per answer"
        value={m.avgAnswerWords.toFixed(1)}
        hint={`longest answer: ${m.longestAnswerWords} words`}
      />
      {m.monologueWords > 0 ? (
        <Stat
          label="Part 2 talk"
          value={`${m.monologueWords} words`}
          hint={`${formatDuration(m.monologueMs)} of speaking`}
        />
      ) : null}
      <Stat label="Words per minute" value={String(Math.round(m.wpm))} />
      <Stat label="Different words" value={String(m.uniqueLemmas)} />
      <Stat label="Errors per 100 words" value={m.errorsPer100.toFixed(1)} />
      <Stat
        label="Grammar accuracy"
        value={m.targetAccuracy === null ? '—' : `${Math.round(m.targetAccuracy * 100)}%`}
      />
      <Stat
        label="Full-sentence hints"
        value={`${Math.round(m.l3Share * 100)}%`}
        hint="share of all hints"
      />
    </div>
  );
}

const CRITERIA = [
  ['fluency', 'Fluency & coherence'],
  ['lexical', 'Vocabulary (lexical resource)'],
  ['grammar', 'Grammar range & accuracy'],
] as const;

/** IELTS-style estimate from the transcript (no pronunciation). */
function SpeakingEstimate({ report }: { report: SessionReport }) {
  const criteria = report.analysis?.criteria;
  if (!criteria) return null;
  const overall = report.metrics?.estimatedBand ?? null;
  return (
    <Card>
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="font-semibold">Speaking estimate (IELTS-style)</h2>
          <p className="text-xs text-slate-500">
            A rough estimate from the transcript, not an official score. Pronunciation is not rated.
          </p>
        </div>
        {overall !== null ? (
          <div className="text-right">
            <div className="text-3xl font-semibold tabular-nums">{overall.toFixed(1)}</div>
            <div className="text-xs text-slate-500">overall</div>
          </div>
        ) : null}
      </div>
      <ul className="space-y-3">
        {CRITERIA.map(([key, label]) => {
          const c = criteria[key];
          return (
            <li key={key} className="text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="font-medium">{label}</span>
                <span className="font-semibold tabular-nums">{c.band.toFixed(1)}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-indigo-500"
                  style={{ width: `${Math.round((c.band / 9) * 100)}%` }}
                />
              </div>
              <div className="mt-1 text-slate-500">{c.comment}</div>
            </li>
          );
        })}
      </ul>
      {criteria.tips.length > 0 ? (
        <div className="mt-4 border-t border-slate-100 pt-3">
          <div className="mb-1 text-sm font-medium">Next time</div>
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
            {criteria.tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </Card>
  );
}

const PART_TITLE: Record<string, string> = {
  warmup: 'Part 1 · Warm-up',
  cue_card: 'Part 2 · Your talk',
  monologue: 'Part 2 · Your talk',
  discussion: 'Part 3 · Discussion',
};

/** Story retelling: which of the story's key words you used. */
function StoryWords({ report }: { report: SessionReport }) {
  const story = report.story;
  if (!story) return null;
  const used = story.words.filter((w) => w.used).length;
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">
          Words from “{story.title}” you used ({used} / {story.words.length})
        </h2>
        <Link to={`/stories/${story.id}`} className="text-sm text-indigo-600 hover:underline">
          Read again
        </Link>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {story.words.map((w) => (
          <span
            key={w.lemma}
            className={`rounded-full px-2.5 py-1 text-xs ${
              w.used ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500'
            }`}
          >
            {w.lemma}
          </span>
        ))}
      </div>
    </Card>
  );
}

function HintsTable({ report }: { report: SessionReport }) {
  const levels = [
    ['1', 'Idea'],
    ['2', 'Starter'],
    ['3', 'Full sentence'],
  ] as const;
  return (
    <Card>
      <h2 className="mb-3 font-semibold">Hints ({report.hints.total})</h2>
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-slate-500">
          <tr>
            <th className="py-1 font-medium">Level</th>
            <th className="font-medium">Used</th>
            <th className="font-medium">Partly</th>
            <th className="font-medium">Ignored</th>
          </tr>
        </thead>
        <tbody>
          {levels.map(([key, label]) => {
            const row = report.hints.byLevel[key];
            return (
              <tr key={key} className="border-t border-slate-100">
                <td className="py-1.5">{label}</td>
                <td>{row.used}</td>
                <td>{row.partial}</td>
                <td>{row.ignored + row.active}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

function TargetsCard({ report }: { report: SessionReport }) {
  return (
    <Card>
      <h2 className="mb-3 font-semibold">Targets in this session</h2>
      <ul className="mb-4 space-y-1 text-sm">
        {report.targets.grammar.map((g) => (
          <li key={g.id} className="flex justify-between">
            <span>{g.name}</span>
            <span className="text-slate-500">
              {g.correct} correct / {g.total} used
            </span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-1.5">
        {report.targets.vocab.map((v) => (
          <span
            key={v.id}
            className={`rounded-full px-2.5 py-1 text-xs ${
              v.used ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500'
            }`}
          >
            {v.lemma}
          </span>
        ))}
      </div>
    </Card>
  );
}

function NewWords({ report }: { report: SessionReport }) {
  const add = useAddWords();
  const inReview = new Set(report.wordsInReview.map((w) => w.toLowerCase()));
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const words = report.analysis?.newVocab ?? [];
  if (words.length === 0) return null;
  const toggle = (word: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(word)) next.delete(word);
      else next.add(word);
      return next;
    });
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">New words</h2>
        <Button
          variant="secondary"
          disabled={selected.size === 0 || add.isPending}
          onClick={() =>
            void add
              .mutateAsync({ sessionId: report.session.id, words: [...selected] })
              .then(() => setSelected(new Set()))
          }
        >
          Add to review ({selected.size})
        </Button>
      </div>
      <ul className="divide-y divide-slate-100">
        {words.map((w) => {
          const added = inReview.has(w.word.toLowerCase());
          return (
            <li key={w.word} className="flex items-start gap-3 py-2.5">
              <input
                type="checkbox"
                className="mt-1"
                checked={added || selected.has(w.word)}
                disabled={added}
                onChange={() => toggle(w.word)}
                aria-label={`Add ${w.word} to review`}
              />
              <div>
                <div className="font-medium">
                  {w.word}{' '}
                  {added ? <span className="text-xs text-emerald-600">in review</span> : null}
                </div>
                <div className="text-sm text-slate-600">{w.meaning}</div>
                <div className="text-sm text-slate-400 italic">{w.example}</div>
              </div>
            </li>
          );
        })}
      </ul>
      {add.error ? <ErrorMessage error={add.error} /> : null}
    </Card>
  );
}

function AnalysisBody({ report }: { report: SessionReport }) {
  const analysis = report.analysis;
  if (!analysis || analysis.status === 'pending') {
    return (
      <Card className="flex items-center gap-3 text-sm text-slate-600">
        <Spinner /> Analysing your session…
      </Card>
    );
  }
  if (analysis.status === 'failed') {
    return (
      <ErrorMessage
        error={new Error('The analysis failed. Metrics and targets are still saved.')}
      />
    );
  }
  return (
    <>
      <SpeakingEstimate report={report} />
      {report.recurringErrors.length > 0 ? (
        <Card>
          <h2 className="mb-3 font-semibold">Your top recurring errors</h2>
          <ol className="space-y-2 text-sm">
            {report.recurringErrors.map((e) => (
              <li key={e.category}>
                <span className="font-medium capitalize">{e.category}</span>{' '}
                <span className="text-slate-400">×{e.count}</span>
                {e.examples[0] ? (
                  <div className="text-slate-500">
                    <s>{e.examples[0].original}</s> → {e.examples[0].corrected}
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        </Card>
      ) : null}

      <Card>
        <h2 className="mb-3 font-semibold">Corrections ({analysis.errors.length})</h2>
        {analysis.errors.length === 0 ? (
          <p className="text-sm text-slate-500">No errors found. Great job!</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {analysis.errors.map((e, i) => (
              <li key={i} className="py-2.5 text-sm">
                <div>
                  <span className="text-red-600 line-through">{e.original}</span>{' '}
                  <span className="text-emerald-700">→ {e.corrected}</span>
                </div>
                <div className="text-slate-500">
                  {e.explanation} <span className="text-xs text-slate-400">· {e.category}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-slate-400">Corrections are added to your review cards.</p>
      </Card>

      {analysis.rewrites.length > 0 ? (
        <Card>
          <h2 className="mb-3 font-semibold">Sound more natural</h2>
          <ul className="space-y-2 text-sm">
            {analysis.rewrites.map((r, i) => (
              <li key={i}>
                <div className="text-slate-500">{r.original}</div>
                <div className="font-medium">{r.natural}</div>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <NewWords report={report} />
    </>
  );
}

/** Session report (T-39). */
export function SessionReportPage() {
  const { sessionId } = useParams();
  const report = useSessionReport(sessionId);
  const data = report.data;
  return (
    <>
      <PageHeader
        title="Session report"
        subtitle={
          data
            ? `${data.unit.title} · ${new Date(data.session.startedAt).toLocaleString()}`
            : undefined
        }
        actions={
          <Link to={data?.story ? `/stories/${data.story.id}` : '/stories'}>
            <Button variant="secondary">
              {data?.story ? 'Back to the story' : 'Back to stories'}
            </Button>
          </Link>
        }
      />
      {report.isLoading ? <Spinner /> : null}
      {report.error ? <ErrorMessage error={report.error} /> : null}
      {data ? (
        <div className="space-y-6">
          {data.unit.status === 'completed' && data.session.mode === 'practice' ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-emerald-800">
              Unit completed! The next unit is unlocked.
            </div>
          ) : null}
          <MetricsRow report={data} />
          <StoryWords report={data} />
          <div className="grid grid-cols-2 gap-6">
            <HintsTable report={data} />
            <TargetsCard report={data} />
          </div>
          <AnalysisBody report={data} />
          <Card>
            <details>
              <summary className="cursor-pointer font-semibold">Transcript</summary>
              <div className="mt-3 space-y-1.5 text-sm">
                {data.utterances.map((u, i) => {
                  const part = PART_TITLE[u.phase ?? ''];
                  const previous = PART_TITLE[data.utterances[i - 1]?.phase ?? ''];
                  return (
                    <div key={u.id}>
                      {part && part !== previous ? (
                        <div className="pt-3 pb-1 text-xs font-semibold tracking-wide text-slate-400 uppercase">
                          {part}
                        </div>
                      ) : null}
                      <p>
                        <b className={u.speaker === 'ai' ? 'text-indigo-600' : 'text-emerald-700'}>
                          {u.speaker === 'ai' ? 'AI' : 'You'}:
                        </b>{' '}
                        {u.text}
                      </p>
                    </div>
                  );
                })}
              </div>
            </details>
          </Card>
        </div>
      ) : null}
    </>
  );
}
