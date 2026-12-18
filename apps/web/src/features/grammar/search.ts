import type { GrammarTopic } from '@engt/shared';

/** Splits text with `**bold**` marks into plain and bold parts. */
export function inlineParts(text: string): { text: string; bold: boolean }[] {
  return text
    .split('**')
    .map((part, i) => ({ text: part, bold: i % 2 === 1 }))
    .filter((part) => part.text !== '');
}

const normalize = (s: string) =>
  s.toLowerCase().replaceAll('**', '').replace(/[’‘]/g, "'").replaceAll('ё', 'е');

/** Every line of a topic as it can be searched and shown as a snippet. */
function topicLines(topic: GrammarTopic): string[] {
  return topic.blocks.flatMap((block) => {
    switch (block.kind) {
      case 'list':
        return block.items.map((i) => (i.ru ? `${i.text} — ${i.ru}` : i.text));
      case 'table':
        return block.rows.map((row) => row.join(' — '));
      default:
        return [block.text];
    }
  });
}

export interface GrammarIndexEntry {
  topic: GrammarTopic;
  title: string;
  lines: { text: string; search: string }[];
}

export function grammarIndex(topics: GrammarTopic[]): GrammarIndexEntry[] {
  return topics.map((topic) => ({
    topic,
    title: normalize(`${topic.title} ${topic.section}`),
    lines: topicLines(topic).map((text) => ({ text, search: normalize(text) })),
  }));
}

export interface GrammarMatch {
  topic: GrammarTopic;
  /** The first lines that contain the query. */
  snippets: string[];
}

const SNIPPETS = 3;

/**
 * Topics with the query in the title first, then topics with it in the text; both keep the order
 * of the guide. Case, curly apostrophes and ё/е do not matter. An empty query returns every topic.
 */
export function searchGrammar(index: GrammarIndexEntry[], query: string): GrammarMatch[] {
  const q = normalize(query.trim());
  if (!q) return index.map(({ topic }) => ({ topic, snippets: [] }));
  const inTitle: GrammarMatch[] = [];
  const inText: GrammarMatch[] = [];
  for (const { topic, title, lines } of index) {
    const snippets = lines
      .filter((l) => l.search.includes(q))
      .slice(0, SNIPPETS)
      .map((l) => l.text);
    if (title.includes(q)) inTitle.push({ topic, snippets });
    else if (snippets.length > 0) inText.push({ topic, snippets });
  }
  return [...inTitle, ...inText];
}
