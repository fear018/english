import type { ReviewGrade, ReviewItem, SpokenCheckResponse } from '@engt/shared';
import { useState } from 'react';
import { checkSpokenAnswer, useGradeReview, useReviewDue } from '../../api/review';
import { useClipRecorder } from '../../audio/useRecorder';
import { Button, Card, EmptyState, ErrorMessage, PageHeader, Spinner } from '../../components/ui';

const GRADES: { grade: ReviewGrade; label: string; style: string }[] = [
  { grade: 'again', label: 'Again', style: 'bg-red-600 hover:bg-red-700' },
  { grade: 'hard', label: 'Hard', style: 'bg-amber-500 hover:bg-amber-600' },
  { grade: 'good', label: 'Good', style: 'bg-emerald-600 hover:bg-emerald-700' },
  { grade: 'easy', label: 'Easy', style: 'bg-sky-600 hover:bg-sky-700' },
];

function SpokenAnswer({
  item,
  onResult,
}: {
  item: ReviewItem;
  onResult: (r: SpokenCheckResponse) => void;
}) {
  const recorder = useClipRecorder();
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (!recorder.recording) {
      await recorder.start();
      return;
    }
    const clip = await recorder.stop();
    if (!clip) return;
    setChecking(true);
    setError(null);
    try {
      onResult(await checkSpokenAnswer(item.id, clip));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check failed');
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      <Button
        variant={recorder.recording ? 'danger' : 'secondary'}
        onClick={() => void toggle()}
        disabled={checking}
      >
        {recorder.recording
          ? 'Stop and check'
          : checking
            ? 'Checking…'
            : 'Say the correct sentence'}
      </Button>
      {recorder.error || error ? (
        <span className="text-sm text-red-600">{recorder.error ?? error}</span>
      ) : null}
    </div>
  );
}

function ReviewCard({
  item,
  onGrade,
  grading,
}: {
  item: ReviewItem;
  onGrade: (g: ReviewGrade) => void;
  grading: boolean;
}) {
  const [revealed, setRevealed] = useState(false);
  const [spoken, setSpoken] = useState<SpokenCheckResponse | null>(null);
  const [answerLine, ...rest] = item.back.split('\n');

  return (
    <Card className="space-y-6">
      <div className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
        {item.type === 'correction' ? 'Fix this sentence' : 'What does this mean?'}
      </div>
      <div className="text-3xl font-medium">{item.front}</div>

      {item.type === 'correction' && !revealed ? (
        <SpokenAnswer
          item={item}
          onResult={(r) => {
            setSpoken(r);
            setRevealed(true);
          }}
        />
      ) : null}

      {revealed ? (
        <div className="space-y-2 border-t border-slate-100 pt-5">
          {spoken ? (
            <div
              className={`rounded-lg px-3 py-2 text-sm ${
                spoken.verdict === 'correct'
                  ? 'bg-emerald-50 text-emerald-800'
                  : spoken.verdict === 'close'
                    ? 'bg-amber-50 text-amber-800'
                    : 'bg-red-50 text-red-700'
              }`}
            >
              You said: “{spoken.transcript || '…'}” · {Math.round(spoken.similarity * 100)}% match
            </div>
          ) : null}
          <div className="text-xl font-medium text-emerald-700">{answerLine}</div>
          {rest.map((line, i) => (
            <div key={i} className="text-slate-600">
              {line}
            </div>
          ))}
        </div>
      ) : null}

      {revealed ? (
        <div className="flex gap-2">
          {GRADES.map((g) => (
            <button
              key={g.grade}
              type="button"
              disabled={grading}
              onClick={() => onGrade(g.grade)}
              className={`flex-1 rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-50 ${g.style}`}
            >
              {g.label}
            </button>
          ))}
        </div>
      ) : (
        <Button onClick={() => setRevealed(true)}>Show answer</Button>
      )}
    </Card>
  );
}

/** Daily review (T-42). */
export function ReviewPage() {
  const due = useReviewDue();
  const grade = useGradeReview();
  const item = due.data?.items[0];
  return (
    <>
      <PageHeader
        title="Review"
        subtitle={
          due.data
            ? `${due.data.dueCount} due · ${due.data.totalCount} cards in total`
            : 'Spaced repetition'
        }
      />
      {due.isLoading ? <Spinner /> : null}
      {due.error ? <ErrorMessage error={due.error} /> : null}
      {grade.error ? <ErrorMessage error={grade.error} /> : null}
      {due.data && !item ? (
        <EmptyState title="All done for now">
          New cards come from corrections and words in your session reports.
        </EmptyState>
      ) : null}
      {item ? (
        <div className="max-w-2xl">
          <ReviewCard
            key={item.id}
            item={item}
            grading={grade.isPending}
            onGrade={(g) => grade.mutate({ id: item.id, grade: g })}
          />
        </div>
      ) : null}
    </>
  );
}
