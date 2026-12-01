import { wordTokens, type StoryTranslation } from '@engt/shared';
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import {
  lookupWord,
  readerParagraphs,
  sentencesBetween,
  type ReaderSentence,
  type WordLookup,
} from './lookup';

type Popup =
  | { kind: 'word'; x: number; y: number; lookup: WordLookup; sentence: ReaderSentence }
  | { kind: 'sentences'; x: number; y: number; sentences: ReaderSentence[] };

/** How many sentences a selection popup shows at most. */
const MAX_SELECTED_SENTENCES = 6;

function PopupCard({ popup, onClose }: { popup: Popup; onClose: () => void }) {
  const [showSentence, setShowSentence] = useState(false);
  const left = Math.max(12, Math.min(popup.x - 160, window.innerWidth - 340));
  return (
    <div
      role="dialog"
      className="fixed z-50 w-80 rounded-xl border border-slate-200 bg-white p-4 shadow-lg"
      style={{ left, top: popup.y + 10 }}
      onMouseDown={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        className="absolute right-3 top-2 text-slate-400 hover:text-slate-700"
        onClick={onClose}
        aria-label="Close"
      >
        ×
      </button>
      {popup.kind === 'word' ? (
        <>
          <div className="pr-6 font-semibold">{popup.lookup.word}</div>
          <div className="mt-1 text-lg text-indigo-700">{popup.lookup.ru ?? '—'}</div>
          {popup.lookup.phrase ? (
            <div className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
              <span className="font-medium">{popup.lookup.phrase.text}</span>
              <span className="text-slate-500"> — {popup.lookup.phrase.ru}</span>
            </div>
          ) : null}
          {showSentence ? (
            <div className="mt-3 border-t border-slate-100 pt-2 text-sm text-slate-600">
              {popup.sentence.translation?.ru}
            </div>
          ) : (
            <button
              type="button"
              className="mt-3 text-sm text-indigo-600 hover:underline"
              onClick={() => setShowSentence(true)}
            >
              Translate the sentence
            </button>
          )}
        </>
      ) : (
        <div className="space-y-2 pr-4 text-sm text-slate-700">
          {popup.sentences.slice(0, MAX_SELECTED_SENTENCES).map((s) => (
            <p key={s.index}>{s.translation?.ru}</p>
          ))}
          {popup.sentences.length > MAX_SELECTED_SENTENCES ? (
            <p className="text-slate-400">Select fewer sentences to see the rest.</p>
          ) : null}
        </div>
      )}
    </div>
  );
}

/** Splits a sentence into clickable words and the text between them. */
function sentenceParts(text: string, onWord: (event: MouseEvent, word: string) => void) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const token of wordTokens(text)) {
    if (token.start > last) parts.push(text.slice(last, token.start));
    parts.push(
      <span
        key={token.start}
        className="cursor-pointer rounded hover:bg-indigo-50"
        onClick={(event) => onWord(event, token.text)}
      >
        {token.text}
      </span>,
    );
    last = token.start + token.text.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

/**
 * Story text with the precomputed translation: tap (or double-click) a word to see it in Russian
 * in this sentence; select text to translate the sentences it touches. No model calls.
 */
export function StoryText({
  paragraphs,
  translation,
}: {
  paragraphs: string[];
  translation: StoryTranslation | null;
}) {
  const reader = useMemo(
    () => readerParagraphs(paragraphs, translation),
    [paragraphs, translation],
  );
  const [popup, setPopup] = useState<Popup | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = () => setPopup(null);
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

  function onWord(event: MouseEvent, word: string, sentence: ReaderSentence) {
    if (!sentence.translation) return;
    // A drag selection across several words is handled by onMouseUp.
    if (/\s/.test(window.getSelection()?.toString().trim() ?? '')) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setPopup({
      kind: 'word',
      x: rect.left + rect.width / 2,
      y: rect.bottom,
      lookup: lookupWord(sentence.translation, word),
      sentence,
    });
  }

  function onMouseUp() {
    const selection = window.getSelection();
    const text = selection?.toString().trim() ?? '';
    if (!selection || selection.rangeCount === 0 || !/\s/.test(text)) return;
    const sentenceOf = (node: Node | null) => {
      const element = node instanceof Element ? node : (node?.parentElement ?? null);
      const found = element?.closest<HTMLElement>('[data-sentence]');
      return found && rootRef.current?.contains(found) ? Number(found.dataset.sentence) : null;
    };
    const from = sentenceOf(selection.anchorNode);
    const to = sentenceOf(selection.focusNode);
    if (from === null || to === null) return;
    const sentences = sentencesBetween(reader, from, to).filter((s) => s.translation);
    if (sentences.length === 0) return;
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    setPopup({ kind: 'sentences', x: rect.left + rect.width / 2, y: rect.bottom, sentences });
  }

  return (
    <>
      <div
        ref={rootRef}
        onMouseUp={onMouseUp}
        className="space-y-4 text-[17px] leading-8 text-slate-800"
      >
        {reader.map((sentences, p) => (
          <p key={p}>
            {sentences.map((sentence, s) => (
              <span key={sentence.index} data-sentence={sentence.index}>
                {sentence.translation
                  ? sentenceParts(sentence.text, (event, word) => onWord(event, word, sentence))
                  : sentence.text}
                {s < sentences.length - 1 ? ' ' : null}
              </span>
            ))}
          </p>
        ))}
      </div>
      {popup ? (
        <PopupCard
          key={`${popup.kind}-${popup.x}-${popup.y}`}
          popup={popup}
          onClose={() => setPopup(null)}
        />
      ) : null}
    </>
  );
}
