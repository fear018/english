import { inlineParts } from '../features/grammar/search';

/** Text with `**bold**` marks. */
export function Rich({ text }: { text: string }) {
  return inlineParts(text).map((part, i) =>
    part.bold ? (
      <b key={i} className="font-semibold text-slate-900">
        {part.text}
      </b>
    ) : (
      part.text
    ),
  );
}
