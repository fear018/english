import { useEffect, useState } from 'react';
import { Button, Card } from '../../components/ui';
import { countWords, pendingUserText, type LiveState } from '../session/liveState';
import { useLiveStore } from '../session/useLiveSession';

/** Seconds since the component mounted (the body remounts per phase). */
function useSecondsSinceMount(): number {
  const [startedAt] = useState(() => Date.now());
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 250);
    return () => clearInterval(id);
  }, [startedAt]);
  return seconds;
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Part 2: the cue card with a preparation countdown, then the talk (timer, live word count,
 * points checklist and nudges on pauses). The AI stays quiet the whole time.
 */
export function CueCardPanel({ onStart, onEnd }: { onStart: () => void; onEnd: () => void }) {
  const card = useLiveStore((s) => s.cueCard);
  const phase = useLiveStore((s) => s.phase);
  if (!card || (phase !== 'cue_card' && phase !== 'monologue')) return null;
  return (
    <CueCardBody
      key={phase}
      card={card}
      preparing={phase === 'cue_card'}
      onStart={onStart}
      onEnd={onEnd}
    />
  );
}

function CueCardBody({
  card,
  preparing,
  onStart,
  onEnd,
}: {
  card: NonNullable<LiveState['cueCard']>;
  preparing: boolean;
  onStart: () => void;
  onEnd: () => void;
}) {
  const monologue = useLiveStore((s) => s.monologue);
  const pending = useLiveStore((s) => pendingUserText(s));
  const elapsed = useSecondsSinceMount();
  const prepElapsed = elapsed;
  const talkElapsed = elapsed;

  const liveWords = monologue.words + countWords(pending);
  const progress = Math.min(1, talkElapsed / Math.max(1, card.speakSeconds));

  return (
    <Card className="space-y-5 border-indigo-200">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-xs font-semibold tracking-wide text-indigo-600 uppercase">
            {preparing ? 'Your card · get ready' : 'Your talk'}
          </div>
          <h2 className="mt-1 text-xl font-semibold">{card.title}</h2>
        </div>
        <div className="text-right">
          <div className="font-mono text-2xl tabular-nums">
            {preparing
              ? formatClock(card.prepSeconds - prepElapsed)
              : `${formatClock(talkElapsed)} / ${formatClock(card.speakSeconds)}`}
          </div>
          <div className="text-xs text-slate-500">
            {preparing ? 'to think' : `${liveWords} words`}
          </div>
        </div>
      </div>

      <div>
        <div className="mb-2 text-sm text-slate-500">You should say:</div>
        <ul className="space-y-1.5">
          {card.points.map((point, index) => {
            const done = monologue.covered.includes(index);
            return (
              <li key={point} className="flex items-start gap-2 text-sm">
                <span
                  className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] ${
                    done
                      ? 'border-emerald-500 bg-emerald-500 text-white'
                      : 'border-slate-300 text-transparent'
                  }`}
                  aria-label={done ? 'covered' : 'not covered yet'}
                >
                  ✓
                </span>
                <span className={done ? 'text-slate-500' : 'text-slate-800'}>{point}</span>
              </li>
            );
          })}
        </ul>
        <div className="mt-2 text-sm text-slate-700">{card.closing}</div>
      </div>

      {preparing ? (
        <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
          <p className="text-sm text-slate-500">
            Think of one or two ideas for each point. No need to write full sentences. When the
            timer ends, just start talking.
          </p>
          <Button onClick={onStart}>Start talking now</Button>
        </div>
      ) : (
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-indigo-500 transition-[width] duration-300"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
          {monologue.nudge ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {monologue.nudge}
            </p>
          ) : (
            <p className="text-sm text-slate-500">
              Keep talking, I’m listening. Go point by point, add a small example and how you felt.
            </p>
          )}
          {pending ? <p className="text-sm text-slate-700 italic">{pending}</p> : null}
          <div className="flex justify-end">
            <Button variant="secondary" onClick={onEnd}>
              I’m done
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

/** One line after the talk: how long and how many words. */
export function MonologueSummary() {
  const monologue = useLiveStore((s) => s.monologue);
  const phase = useLiveStore((s) => s.phase);
  if (monologue.status !== 'done' || phase !== 'discussion') return null;
  return (
    <div className="rounded-lg bg-indigo-50 px-4 py-2 text-sm text-indigo-900">
      Your talk: {monologue.words} words in {formatClock(monologue.speakingMs / 1000)} of speaking.
      Now let’s discuss it a bit more.
    </div>
  );
}
