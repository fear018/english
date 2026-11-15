export type Segment =
  | { kind: 'word'; text: string; start: number }
  | { kind: 'gloss'; text: string; start: number; gloss: number }
  | { kind: 'text'; text: string };

const WORD = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Splits a paragraph into clickable words, highlighted glossary phrases (first occurrence of each
 * entry's text, longest first, no overlaps) and the text between them.
 */
export function segmentParagraph(paragraph: string, glossTexts: string[]): Segment[] {
  const marks: { start: number; end: number; gloss: number }[] = [];
  const order = glossTexts
    .map((text, gloss) => ({ text: text.trim(), gloss }))
    .filter((g) => g.text)
    .sort((a, b) => b.text.length - a.text.length);
  for (const { text, gloss } of order) {
    const re = new RegExp(`(?<![A-Za-z])${escape(text)}(?![A-Za-z])`, 'i');
    const match = re.exec(paragraph);
    if (!match) continue;
    const start = match.index;
    const end = start + match[0].length;
    if (marks.some((m) => start < m.end && end > m.start)) continue;
    marks.push({ start, end, gloss });
  }
  marks.sort((a, b) => a.start - b.start);

  const segments: Segment[] = [];
  const pushPlain = (from: number, to: number) => {
    const chunk = paragraph.slice(from, to);
    let last = 0;
    for (const match of chunk.matchAll(WORD)) {
      const index = match.index;
      if (index > last) segments.push({ kind: 'text', text: chunk.slice(last, index) });
      segments.push({ kind: 'word', text: match[0], start: from + index });
      last = index + match[0].length;
    }
    if (last < chunk.length) segments.push({ kind: 'text', text: chunk.slice(last) });
  };
  let cursor = 0;
  for (const mark of marks) {
    pushPlain(cursor, mark.start);
    segments.push({
      kind: 'gloss',
      text: paragraph.slice(mark.start, mark.end),
      start: mark.start,
      gloss: mark.gloss,
    });
    cursor = mark.end;
  }
  pushPlain(cursor, paragraph.length);
  return segments;
}

/** The sentence around a character offset (translation context). */
export function sentenceAt(paragraph: string, offset: number): string {
  const ends = /[.!?…]+["”’)]*(?=\s|$)/g;
  let start = 0;
  for (const match of paragraph.matchAll(ends)) {
    const end = match.index + match[0].length;
    if (end > offset) return paragraph.slice(start, end).trim();
    start = end;
  }
  return paragraph.slice(start).trim();
}
