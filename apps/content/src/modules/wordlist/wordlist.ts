export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

export function cefrIndex(level: CefrLevel): number {
  return CEFR_LEVELS.indexOf(level);
}

/** One word of a word list with its part of speech and CEFR level. */
export interface WordlistRow {
  word: string;
  pos: string;
  level: CefrLevel;
}
