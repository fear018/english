import type { ModelStory, StoryPart } from '@engt/shared';
import { Fragment, type ReactNode } from 'react';

/** Labels (with text, never color alone) for the role of each sentence. */
export const PART_LABEL: Record<StoryPart, { label: string; style: string }> = {
  opening: { label: 'Answer', style: 'bg-indigo-50 text-indigo-700' },
  detail: { label: 'Detail', style: 'bg-sky-50 text-sky-700' },
  reason: { label: 'Why', style: 'bg-amber-50 text-amber-800' },
  example: { label: 'Example', style: 'bg-emerald-50 text-emerald-700' },
  feeling: { label: 'Feeling', style: 'bg-pink-50 text-pink-700' },
  wrap_up: { label: 'Wrap-up', style: 'bg-slate-100 text-slate-600' },
};

/** Splits text into plain and highlighted parts for the given phrases (case-insensitive). */
export function highlightParts(text: string, phrases: string[]): { text: string; hit: boolean }[] {
  const wanted = phrases
    .map((p) => p.trim())
    .filter((p) => p.length > 1)
    .sort((a, b) => b.length - a.length)
    .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (wanted.length === 0) return [{ text, hit: false }];
  const pattern = new RegExp(`(${wanted.join('|')})`, 'gi');
  return text
    .split(pattern)
    .filter((part) => part !== '')
    .map((part) => ({ text: part, hit: wanted.some((w) => new RegExp(`^${w}$`, 'i').test(part)) }));
}

function Highlighted({ text, phrases }: { text: string; phrases: string[] }): ReactNode {
  return highlightParts(text, phrases).map((part, i) =>
    part.hit ? (
      <mark key={i} className="rounded bg-yellow-100 px-0.5 text-inherit">
        {part.text}
      </mark>
    ) : (
      <Fragment key={i}>{part.text}</Fragment>
    ),
  );
}

/** The pre-session master class: model answer, model dialogue, how it's built, useful chunks. */
export function ModelStoryView({ story }: { story: ModelStory }) {
  const phrases = story.chunks.map((c) => c.phrase);
  return (
    <div className="space-y-8">
      <div>
        <div className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
          {story.title}
        </div>
        <h2 className="mt-1 text-2xl font-semibold">“{story.question}”</h2>
        <div className="mt-1 text-sm text-slate-500">{story.speaker} answers:</div>
      </div>

      <ol className="space-y-2.5">
        {story.monologue.map((sentence, i) => {
          const part = PART_LABEL[sentence.part];
          return (
            <li key={i} className="flex items-start gap-3">
              <span
                className={`mt-1 w-20 shrink-0 rounded-full px-2 py-0.5 text-center text-xs font-medium ${part.style}`}
              >
                {part.label}
              </span>
              <span className="text-lg leading-relaxed text-slate-800">
                <Highlighted text={sentence.text} phrases={phrases} />
              </span>
            </li>
          );
        })}
      </ol>

      <div>
        <h3 className="mb-2 font-semibold">How it’s built</h3>
        <ul className="list-disc space-y-1 pl-5 text-slate-700">
          {story.tips.map((tip, i) => (
            <li key={i}>{tip}</li>
          ))}
        </ul>
      </div>

      <div>
        <h3 className="mb-2 font-semibold">The same topic as a chat between friends</h3>
        <div className="space-y-2">
          {story.dialogue.map((line, i) => (
            <div key={i} className={`flex ${line.speaker === 'B' ? 'justify-end' : ''}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-2 ${
                  line.speaker === 'A' ? 'bg-slate-100 text-slate-800' : 'bg-indigo-600 text-white'
                }`}
              >
                <span className="mr-2 text-xs font-semibold opacity-60">{line.speaker}</span>
                {line.text}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h3 className="mb-2 font-semibold">Useful chunks</h3>
        <table className="w-full text-sm">
          <tbody>
            {story.chunks.map((chunk) => (
              <tr key={chunk.phrase} className="border-t border-slate-100 align-top">
                <td className="py-1.5 pr-4 font-medium">{chunk.phrase}</td>
                <td className="py-1.5 pr-4 text-slate-600">{chunk.meaning}</td>
                <td className="py-1.5 text-slate-500">{chunk.ru}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
