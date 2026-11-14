export interface TimedWord {
  word: string;
  start: number;
  end: number;
}

export interface SrtOptions {
  maxChars: number;
  maxDurationMs: number;
  /** A silence longer than this starts a new cue. */
  gapMs: number;
}

export const DEFAULT_SRT_OPTIONS: SrtOptions = { maxChars: 84, maxDurationMs: 6000, gapMs: 800 };

export function formatSrtTime(ms: number): string {
  const total = Math.max(0, Math.round(ms));
  const h = Math.floor(total / 3_600_000);
  const m = Math.floor((total % 3_600_000) / 60_000);
  const s = Math.floor((total % 60_000) / 1000);
  const milli = total % 1000;
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(milli, 3)}`;
}

/** Splits a cue into at most two lines of roughly equal length. */
function wrap(text: string, maxLine: number): string {
  if (text.length <= maxLine) return text;
  const words = text.split(' ');
  let best = text;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const diff = Math.abs(a.length - b.length);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = `${a}\n${b}`;
    }
  }
  return best;
}

/**
 * Builds SRT subtitles from word timestamps (T-48). New cue on: long pause, sentence end,
 * max characters or max duration.
 */
export function buildSrt(words: TimedWord[], options: SrtOptions = DEFAULT_SRT_OPTIONS): string {
  const cues: { start: number; end: number; text: string }[] = [];
  let current: TimedWord[] = [];

  const flush = () => {
    const first = current[0];
    const last = current.at(-1);
    if (first && last) {
      cues.push({ start: first.start, end: last.end, text: current.map((w) => w.word).join(' ') });
    }
    current = [];
  };

  for (const word of words) {
    const first = current[0];
    const last = current.at(-1);
    if (first && last) {
      const text = [...current, word].map((w) => w.word).join(' ');
      if (
        word.start - last.end > options.gapMs ||
        word.end - first.start > options.maxDurationMs ||
        text.length > options.maxChars
      ) {
        flush();
      }
    }
    current.push(word);
    if (/[.!?]$/.test(word.word)) flush();
  }
  flush();

  return cues
    .map(
      (cue, i) =>
        `${i + 1}\n${formatSrtTime(cue.start)} --> ${formatSrtTime(cue.end)}\n${wrap(cue.text, Math.ceil(options.maxChars / 2))}\n`,
    )
    .join('\n');
}
