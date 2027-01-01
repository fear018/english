import type { PolishBlock, PolishLevel, PolishTopic } from '@engt/shared';
import { useState } from 'react';
import { useLocation } from 'react-router';
import { Rich } from '../../components/Rich';
import { Line, PolishPage } from './PolishPage';

function Block({ block }: { block: PolishBlock }) {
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
        <p className="leading-relaxed text-slate-700">
          <Rich text={block.text} />
        </p>
      );
    case 'list':
      return (
        <ul className="list-disc space-y-1 pl-5 marker:text-slate-300">
          {block.items.map((item, i) => (
            <li key={i}>
              <Rich text={item} />
            </li>
          ))}
        </ul>
      );
    case 'examples':
      return (
        <ul className="space-y-1">
          {block.items.map((line, i) => (
            <li key={i}>
              <Line line={line} />
            </li>
          ))}
        </ul>
      );
    case 'table': {
      const [head = [], ...rows] = block.rows;
      return (
        <div className="overflow-x-auto">
          <table className="text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200">
                {head.map((cell, c) => (
                  <th key={c} className="py-1.5 pr-8 font-semibold">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, r) => (
                <tr key={r} className="border-b border-slate-100">
                  {row.map((cell, c) => (
                    <td key={c} className="py-1.5 pr-8">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
  }
}

function TopicRow({
  topic,
  number,
  linked,
}: {
  topic: PolishTopic;
  number: number;
  linked: boolean;
}) {
  const [open, setOpen] = useState(linked);
  return (
    <li id={topic.id} className="scroll-mt-4 border-b border-slate-100 last:border-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full gap-3 px-4 py-3 text-left font-medium hover:bg-slate-50"
      >
        <span className="w-5 shrink-0 text-right text-slate-400">{number}</span>
        {topic.title}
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

/** Lessons in the order to learn them; the one named in the link (#nasal) is open. */
function TopicList({ topics }: { topics: PolishTopic[] }) {
  const { hash } = useLocation();
  return (
    <ul className="rounded-xl border border-slate-200 bg-white shadow-sm">
      {topics.map((topic, i) => {
        const linked = hash === `#${topic.id}`;
        return (
          <TopicRow key={`${topic.id}-${linked}`} topic={topic} number={i + 1} linked={linked} />
        );
      })}
    </ul>
  );
}

const READING_SUBTITLE: Record<PolishLevel, string> = {
  a0: 'Как читать по-польски с нуля. Иди по порядку, каждый урок занимает 5–10 минут.',
  a1: 'Короткие тексты. Сначала прочитай вслух сам, потом проверь перевод и ответь на вопросы.',
};

const GRAMMAR_SUBTITLE: Record<PolishLevel, string> = {
  a0: 'Только то, что нужно на старте. От самого важного к более редкому.',
  a1: 'Падежи, прошедшее и будущее, вид глагола. Иди по порядку: темы опираются друг на друга.',
};

/** A0: how to read Polish, from zero. A1: short texts. */
export function PolishReadingPage({ level }: { level: PolishLevel }) {
  return (
    <PolishPage level={level} title="Чтение" subtitle={READING_SUBTITLE[level]}>
      {(course) => <TopicList topics={course.reading} />}
    </PolishPage>
  );
}

/** Grammar, explained in Russian. */
export function PolishGrammarPage({ level }: { level: PolishLevel }) {
  return (
    <PolishPage level={level} title="Грамматика" subtitle={GRAMMAR_SUBTITLE[level]}>
      {(course) => <TopicList topics={course.grammar} />}
    </PolishPage>
  );
}
