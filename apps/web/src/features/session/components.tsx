import type { UnitDetail } from '@engt/shared';
import { useEffect, useRef, useState } from 'react';
import { activeHint, awaitingRepeat, countWords } from './liveState';
import { useLiveStore } from './useLiveSession';

const HINT_LABELS = { 1: 'Idea', 2: 'Sentence starter', 3: 'Full sentence' } as const;

/** Latest AI reply in focus (large font), earlier turns scroll up (T-26). */
export function AiMessages() {
  const entries = useLiveStore((s) => s.entries);
  const streaming = useLiveStore((s) => s.streamingReply);
  const aiEntries = entries.filter((e) => e.speaker === 'ai');
  const latest = streaming?.text ?? aiEntries.at(-1)?.text ?? '';
  const history = streaming ? aiEntries.slice(-3) : aiEntries.slice(-4, -1);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [latest, history.length]);

  return (
    <div ref={scrollRef} className="flex max-h-[45vh] flex-col gap-4 overflow-y-auto pr-2">
      {history.map((entry) => (
        <p key={entry.id} className="text-lg leading-relaxed text-slate-400">
          {entry.text}
        </p>
      ))}
      {latest ? (
        <p className="text-3xl leading-snug font-medium text-slate-900">
          {latest}
          {streaming ? (
            <span className="ml-1 inline-block h-6 w-2 animate-pulse bg-indigo-400 align-middle" />
          ) : null}
        </p>
      ) : (
        <p className="text-2xl text-slate-300">The AI partner will start in a moment…</p>
      )}
    </div>
  );
}

/** "Your turn" indicator driven by turn_state (R-03) and the VAD state. */
export function TurnIndicator({ speaking }: { speaking: boolean }) {
  const state = useLiveStore((s) => s.turnState);
  const repeating = useLiveStore((s) => awaitingRepeat(s));
  let label = 'Connecting…';
  let style = 'bg-slate-100 text-slate-500';
  if (repeating && state === 'user_turn') {
    label = speaking ? 'Listening…' : 'Repeat the sentence';
    style = 'bg-rose-600 text-white';
  } else if (state === 'user_turn' && speaking) {
    label = 'Listening…';
    style = 'bg-emerald-100 text-emerald-700';
  } else if (state === 'user_turn') {
    label = 'Your turn';
    style = 'bg-emerald-600 text-white';
  } else if (state === 'ai_replying' || state === 'processing') {
    label = speaking ? 'Listening…' : 'AI is thinking…';
    style = 'bg-indigo-100 text-indigo-700';
  } else if (state === 'ended') {
    label = 'Session ended';
  }
  return (
    <div
      className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold ${style}`}
    >
      {state === 'user_turn' ? (
        <span className="h-2 w-2 animate-pulse rounded-full bg-current" />
      ) : null}
      {label}
    </div>
  );
}

/** What the learner is saying right now (grey interim text). */
export function LiveUserText() {
  const finals = useLiveStore((s) => s.pendingFinals);
  const interim = useLiveStore((s) => s.interim);
  if (finals.length === 0 && !interim) return <div className="h-7" />;
  return (
    <p className="min-h-7 text-lg text-slate-600">
      <span className="text-slate-700">{finals.join(' ')} </span>
      <span className="text-slate-400">{interim}</span>
    </p>
  );
}

export function HintCard({ onRequest, disabled }: { onRequest: () => void; disabled: boolean }) {
  const hint = useLiveStore((s) => activeHint(s));
  const hints = useLiveStore((s) => s.hints);
  const statuses = useLiveStore((s) => s.hintStatuses);
  const last = hints.at(-1);
  const lastStatus = last ? statuses[last.id] : undefined;

  return (
    <div className="flex min-h-24 items-center justify-between gap-6 rounded-xl border border-amber-200 bg-amber-50 px-6 py-4">
      <div className="min-w-0">
        {hint ? (
          <>
            <div className="text-xs font-semibold tracking-wide text-amber-700 uppercase">
              Hint · {HINT_LABELS[hint.level]}
            </div>
            <div className="mt-1 text-xl font-medium text-amber-950">{hint.text}</div>
          </>
        ) : last && lastStatus && lastStatus !== 'active' ? (
          <div className="text-sm text-amber-800">
            Last hint{' '}
            {lastStatus === 'used'
              ? 'used ✓'
              : lastStatus === 'partial'
                ? 'partly used'
                : 'not used'}
          </div>
        ) : (
          <div className="text-sm text-amber-800/70">
            Stuck? A hint appears after a pause, or press Space.
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={onRequest}
        disabled={disabled}
        className="shrink-0 rounded-lg border border-amber-300 bg-white px-4 py-2 text-sm font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-40"
      >
        Hint <kbd className="ml-1 rounded bg-amber-100 px-1.5 text-xs">Space</kbd>
      </button>
    </div>
  );
}

/** Unit targets with live counts (T-28, T-35). */
export function TargetsChecklist({ unit }: { unit: UnitDetail }) {
  const targets = useLiveStore((s) => s.targets);
  const required = unit.requirements.grammarCorrectMin;
  return (
    <div className="space-y-5">
      <div>
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
          Grammar
        </h3>
        <ul className="space-y-2">
          {unit.grammar.map((g) => {
            const session = targets[g.id]?.correct ?? 0;
            const total = (unit.progress.grammarCorrect[g.id] ?? 0) + session;
            return (
              <li key={g.id} className="rounded-lg bg-slate-50 px-3 py-2">
                <div className="flex items-center justify-between gap-2 text-sm font-medium">
                  <span>{g.name}</span>
                  <span className={session > 0 ? 'text-emerald-600' : 'text-slate-400'}>
                    +{session}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${Math.min(100, (total / required) * 100)}%` }}
                  />
                </div>
                <div className="mt-1 text-xs text-slate-400">
                  {Math.min(total, required)} / {required} correct in this unit
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      <div>
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Words</h3>
        <div className="flex flex-wrap gap-1.5">
          {unit.vocab.map((v) => {
            const usedNow = (targets[v.id]?.total ?? 0) > 0;
            const usedBefore = unit.progress.vocabUsed.includes(v.id);
            return (
              <span
                key={v.id}
                title={v.example}
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                  usedNow
                    ? 'bg-emerald-600 text-white'
                    : usedBefore
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-600'
                }`}
              >
                {v.lemma}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function MicMeter({ level, active }: { level: number; active: boolean }) {
  return (
    <div className="flex h-6 items-end gap-0.5" aria-label="Microphone level">
      {Array.from({ length: 8 }, (_, i) => (
        <span
          key={i}
          className={`w-1 rounded-sm transition-all ${
            active && level * 8 > i ? 'bg-emerald-500' : 'bg-slate-200'
          }`}
          style={{ height: `${30 + i * 10}%` }}
        />
      ))}
    </div>
  );
}

export function useElapsed(running: boolean): string {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [running]);
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function SessionError() {
  const error = useLiveStore((s) => s.error);
  if (!error) return null;
  return (
    <div
      className={`rounded-lg border px-4 py-3 text-sm ${
        error.fatal
          ? 'border-red-200 bg-red-50 text-red-700'
          : 'border-amber-200 bg-amber-50 text-amber-800'
      }`}
    >
      {error.message}
    </div>
  );
}

/** Chunks for answering the latest question; used ones turn green (vocabulary support). */
export function WordBank() {
  const bank = useLiveStore((s) => s.wordBank);
  const entries = useLiveStore((s) => s.entries);
  const lastAi = [...entries].reverse().find((e) => e.speaker === 'ai');
  if (!bank || bank.phrases.length === 0 || (lastAi && lastAi.turnIndex > bank.turnIndex)) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-medium text-slate-500">Words you can use:</span>
      {bank.phrases.map((phrase) => {
        const used = bank.used.includes(phrase);
        return (
          <span
            key={phrase}
            className={`rounded-full border px-3 py-1 text-sm ${
              used
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-indigo-200 bg-indigo-50 text-indigo-800'
            }`}
          >
            {used ? '✓ ' : ''}
            {phrase}
          </span>
        );
      })}
    </div>
  );
}

/** Live words-per-answer meter with the goal, plus the last answer's length. */
export function AnswerMeter({ goal }: { goal: number }) {
  const current = useLiveStore((s) => countWords([...s.pendingFinals, s.interim].join(' ')));
  const answers = useLiveStore((s) => s.answerWords);
  const last = answers.at(-1);
  const speaking = current > 0;
  const value = speaking ? current : (last ?? 0);
  const reached = value >= goal;
  return (
    <div className="flex items-center gap-3 text-xs text-slate-500">
      <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-100" aria-hidden>
        <div
          className={`h-full rounded-full ${reached ? 'bg-emerald-500' : 'bg-indigo-400'}`}
          style={{ width: `${Math.min(100, (value / goal) * 100)}%` }}
        />
      </div>
      <span className="tabular-nums">
        {speaking
          ? `${current} words`
          : last !== undefined
            ? `Last answer: ${last} words`
            : 'Answer goal'}
        {` · goal ${goal}+`}
        {reached && (speaking || last !== undefined) ? ' ✓' : ''}
      </span>
    </div>
  );
}

/** Fix and repeat: the corrected and the natural version of the learner's last answer. */
export function CorrectionCard({ onSkip }: { onSkip: () => void }) {
  const correction = useLiveStore((s) => s.correction);
  if (!correction || correction.status === 'skipped') return null;
  const waiting = correction.status === 'waiting' || correction.status === 'try_again';
  const done = correction.status === 'done';
  return (
    <div
      className={`rounded-xl border px-6 py-4 ${
        done ? 'border-emerald-200 bg-emerald-50' : 'border-rose-200 bg-rose-50'
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="text-xs font-semibold tracking-wide uppercase">
          {done ? (
            <span className="text-emerald-700">✓ That’s it!</span>
          ) : correction.status === 'try_again' ? (
            <span className="text-rose-700">Almost — say it once more</span>
          ) : waiting ? (
            <span className="text-rose-700">Say it again, out loud</span>
          ) : (
            <span className="text-rose-700">A better way to say it</span>
          )}
        </div>
        {waiting ? (
          <button
            type="button"
            onClick={onSkip}
            className="text-xs text-slate-500 hover:text-slate-700"
          >
            Skip
          </button>
        ) : null}
      </div>
      <div className="mt-1 text-sm text-slate-500 line-through decoration-rose-300">
        {correction.original}
      </div>
      <div className="mt-2 text-xl font-medium text-slate-900">{correction.corrected}</div>
      {correction.natural && correction.natural !== correction.corrected ? (
        <div className="mt-2 text-slate-700">
          <span className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
            Or more natural:{' '}
          </span>
          {correction.natural}
        </div>
      ) : null}
      {correction.notes.length > 0 ? (
        <ul className="mt-2 text-xs text-slate-500">
          {correction.notes.map((note) => (
            <li key={note}>• {note}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
