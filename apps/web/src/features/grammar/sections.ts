import { GRAMMAR_TIMES, type GrammarTime } from '@engt/shared';
import type { GrammarMatch } from './search';

export type GrammarSectionId = GrammarTime | 'other';

export interface GrammarSection {
  id: GrammarSectionId;
  matches: GrammarMatch[];
}

/**
 * The Grammar tab's sections: past, present, future, then every topic without a time. Each keeps
 * the order of the guide (most used first); empty sections are left out.
 */
export function grammarSections(matches: GrammarMatch[]): GrammarSection[] {
  const ids: GrammarSectionId[] = [...GRAMMAR_TIMES, 'other'];
  return ids
    .map((id) => ({
      id,
      matches: matches.filter((m) => (m.topic.time ?? 'other') === id),
    }))
    .filter((section) => section.matches.length > 0);
}
