import { useEffect, useRef, useState } from 'react';
import { pendingUserText } from './liveState';
import { useLiveStore } from './useLiveSession';

/** Collapsible transcript: final text in normal color, the in-progress utterance in grey (T-21). */
export function TranscriptPanel({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const entries = useLiveStore((s) => s.entries);
  const pending = useLiveStore((s) => pendingUserText(s));
  const finals = useLiveStore((s) => s.pendingFinals);
  const interim = useLiveStore((s) => s.interim);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ block: 'end' });
  }, [open, entries.length, pending]);

  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-slate-700"
      >
        <span>Transcript</span>
        <span className="text-xs text-slate-400">{open ? 'Hide' : 'Show'}</span>
      </button>
      {open ? (
        <div className="max-h-72 space-y-2 overflow-y-auto border-t border-slate-100 px-4 py-3 text-sm">
          {entries.length === 0 && !pending ? (
            <div className="text-slate-400">Nothing yet.</div>
          ) : null}
          {entries.map((entry) => (
            <div key={entry.id} className="flex gap-2">
              <span
                className={`w-10 shrink-0 text-xs font-semibold uppercase ${
                  entry.speaker === 'ai' ? 'text-indigo-500' : 'text-emerald-600'
                }`}
              >
                {entry.speaker === 'ai' ? 'AI' : 'You'}
              </span>
              <span className="text-slate-800">{entry.text}</span>
            </div>
          ))}
          {pending ? (
            <div className="flex gap-2">
              <span className="w-10 shrink-0 text-xs font-semibold uppercase text-emerald-600">
                You
              </span>
              <span>
                <span className="text-slate-800">{finals.join(' ')} </span>
                <span className="text-slate-400">{interim}</span>
              </span>
            </div>
          ) : null}
          <div ref={endRef} />
        </div>
      ) : null}
    </section>
  );
}
