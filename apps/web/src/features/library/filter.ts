export type Presence = 'all' | 'in' | 'missing';

export interface FilterOptions {
  query: string;
  /** A CEFR level, or 'all'. */
  level: string;
  presence: Presence;
}

/**
 * Filters library entries (words or grammar items) by search text, CEFR level and whether they
 * occur in any story. `text` returns the searchable strings of an entry.
 */
export function filterEntries<T extends { level: string; storyCount: number }>(
  entries: T[],
  options: FilterOptions,
  text: (entry: T) => (string | null)[],
): T[] {
  const query = options.query.trim().toLowerCase();
  return entries.filter(
    (e) =>
      (options.level === 'all' || e.level === options.level) &&
      (options.presence === 'all' ||
        (options.presence === 'in' ? e.storyCount > 0 : e.storyCount === 0)) &&
      (!query || text(e).some((t) => t?.toLowerCase().includes(query))),
  );
}

/** Splits a sentence around the first case-insensitive occurrence of `highlight`. */
export function highlightParts(
  sentence: string,
  highlight: string | null,
): { before: string; match: string; after: string } {
  const normalize = (s: string) => s.toLowerCase().replace(/[’‘]/g, "'");
  const index = highlight ? normalize(sentence).indexOf(normalize(highlight)) : -1;
  if (!highlight || index === -1) return { before: sentence, match: '', after: '' };
  return {
    before: sentence.slice(0, index),
    match: sentence.slice(index, index + highlight.length),
    after: sentence.slice(index + highlight.length),
  };
}
