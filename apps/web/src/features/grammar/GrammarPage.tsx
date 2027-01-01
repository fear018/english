import type { GrammarBlock, GrammarTopic } from '@engt/shared';
import { useMemo, useState } from 'react';
import { useGrammar } from '../../api/library';
import { ErrorMessage, PageHeader, Spinner } from '../../components/ui';
import { grammarIndex, inlineParts, searchGrammar, type GrammarMatch } from './search';
import { grammarSections, type GrammarSectionId } from './sections';

const SECTION_TEXT: Record<GrammarSectionId, { label: string; hint: string }> = {
  past: { label: 'Past', hint: 'прошедшее' },
  present: { label: 'Present', hint: 'настоящее' },
  future: { label: 'Future', hint: 'будущее' },
  other: { label: 'Other', hint: 'всё, что не привязано ко времени' },
};

type Priority = GrammarTopic['priority'];

const PRIORITIES: { id: Priority; label: string; hint: string; style: string }[] = [
  {
    id: 'high',
    label: 'High priority',
    hint: 'you need it every day',
    style: 'bg-rose-100 text-rose-700',
  },
  {
    id: 'medium',
    label: 'Medium priority',
    hint: 'comes up often',
    style: 'bg-amber-100 text-amber-800',
  },
  {
    id: 'low',
    label: 'Low priority',
    hint: 'rare or formal, enough to recognize it',
    style: 'bg-slate-100 text-slate-600',
  },
];

function Rich({ text }: { text: string }) {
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

function Block({ block }: { block: GrammarBlock }) {
  switch (block.kind) {
    case 'heading':
      return block.level === 2 ? (
        <h3 className="border-t border-slate-200 pt-4 font-semibold first:border-0 first:pt-0">
          {block.text}
        </h3>
      ) : (
        <h4 className="pt-2 text-sm font-semibold text-indigo-700">{block.text}</h4>
      );
    case 'text':
      return (
        <p className="text-sm leading-relaxed text-slate-700">
          <Rich text={block.text} />
        </p>
      );
    case 'list':
      return (
        <ul className="list-disc space-y-1 pl-5 text-sm marker:text-slate-300">
          {block.items.map((item, i) => (
            <li key={i}>
              <Rich text={item.text} />
              {item.ru ? (
                <span className="text-slate-500">
                  {' — '}
                  <Rich text={item.ru} />
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      );
    case 'table':
      return (
        <div className="overflow-x-auto">
          <table className="text-left text-sm">
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r} className="border-b border-slate-100">
                  {row.map((cell, c) =>
                    r === 0 ? (
                      <th key={c} className="py-1.5 pr-6 font-semibold">
                        {cell}
                      </th>
                    ) : (
                      <td key={c} className="py-1.5 pr-6">
                        {cell}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

function TopicRow({ topic, snippets }: GrammarMatch) {
  const [open, setOpen] = useState(false);
  const priority = PRIORITIES.find((p) => p.id === topic.priority);
  return (
    <li className="border-b border-slate-100 last:border-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-slate-50"
      >
        <span className="min-w-0">
          <span className="font-medium">{topic.title}</span>
          <span className="ml-2 text-xs text-slate-400">{topic.section}</span>
          {!open && snippets.length > 0 ? (
            <span className="mt-1 block space-y-0.5 text-sm text-slate-500">
              {snippets.map((line, i) => (
                <span key={i} className="block">
                  <Rich text={line} />
                </span>
              ))}
            </span>
          ) : null}
        </span>
        {priority ? (
          <span
            className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${priority.style}`}
          >
            {priority.label}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="space-y-3 px-4 pt-1 pb-6">
          {topic.blocks.map((block, i) => (
            <Block key={i} block={block} />
          ))}
        </div>
      ) : null}
    </li>
  );
}

function TopicList({ matches }: { matches: GrammarMatch[] }) {
  return (
    <ul className="rounded-xl border border-slate-200 bg-white shadow-sm">
      {matches.map((m) => (
        <TopicRow key={m.topic.id} {...m} />
      ))}
    </ul>
  );
}

/**
 * The grammar guide (rules in Russian with examples) in sections by time (past, present, future,
 * other), each from the most used topics to the rarest. A search shows one flat list.
 */
export function GrammarPage() {
  const grammar = useGrammar();
  const [query, setQuery] = useState('');
  const index = useMemo(() => grammarIndex(grammar.data?.topics ?? []), [grammar.data]);
  const matches = useMemo(() => searchGrammar(index, query), [index, query]);

  return (
    <>
      <PageHeader
        title="Grammar"
        subtitle="Rules with examples, by time: past, present, future, then everything else. What people use most comes first."
      />
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search grammar (e.g. present perfect, would, пассив)…"
        aria-label="Search grammar"
        className="mb-6 w-full rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm outline-none focus:border-indigo-400"
      />
      {grammar.isLoading ? <Spinner /> : null}
      {grammar.error ? <ErrorMessage error={grammar.error} /> : null}
      {grammar.data && matches.length === 0 ? (
        <p className="text-sm text-slate-500">Nothing found.</p>
      ) : null}
      {matches.length === 0 ? null : query.trim() ? (
        <TopicList matches={matches} />
      ) : (
        <div className="space-y-10">
          {grammarSections(matches).map((section) => (
            <section key={section.id}>
              <h2 className="mb-3 border-b border-slate-200 pb-1 text-lg font-semibold">
                {SECTION_TEXT[section.id].label}{' '}
                <span className="font-normal text-slate-400">
                  — {SECTION_TEXT[section.id].hint} ({section.matches.length})
                </span>
              </h2>
              <div className="space-y-6">
                {PRIORITIES.map(({ id, label, hint }) => {
                  const inPriority = section.matches.filter((m) => m.topic.priority === id);
                  return inPriority.length === 0 ? null : (
                    <div key={id}>
                      <h3 className="mb-2 text-sm font-semibold">
                        {label} <span className="font-normal text-slate-400">— {hint}</span>
                      </h3>
                      <TopicList matches={inPriority} />
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
