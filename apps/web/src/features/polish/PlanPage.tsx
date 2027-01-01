import type { PolishCourse, PolishLevel, PolishTab } from '@engt/shared';
import { Link } from 'react-router';
import { PolishPage } from './PolishPage';

const TITLE: Record<PolishLevel, string> = {
  a0: 'Польский с нуля: A0',
  a1: 'Польский: A1',
};

const TAB_LABEL: Record<PolishTab, string> = {
  reading: 'Чтение',
  words: 'Слова',
  phrases: 'Фразы',
  dialogues: 'Диалог',
  grammar: 'Грамматика',
};

const partTitle = (course: PolishCourse, tab: PolishTab, id: string) =>
  course[tab].find((part) => part.id === id)?.title ?? id;

/** What to learn on each day, with links to the lessons. */
export function PolishPlanPage({ level }: { level: PolishLevel }) {
  return (
    <PolishPage
      level={level}
      title={TITLE[level]}
      subtitle="План по дням, примерно 30–40 минут в день. Не успел за день — раздели на два, спешить некуда."
    >
      {(course) => (
        <ol className="space-y-3">
          {course.plan.map((day) => (
            <li
              key={day.title}
              className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm"
            >
              <h2 className="font-semibold">{day.title}</h2>
              <p className="mt-0.5 text-sm text-slate-500">{day.task}</p>
              <ul className="mt-2 space-y-1 text-sm">
                {day.links.map(({ tab, id }) => (
                  <li key={`${tab}-${id}`}>
                    <span className="inline-block w-24 text-slate-400">{TAB_LABEL[tab]}</span>
                    <Link
                      to={`/polish/${level}/${tab}#${id}`}
                      className="font-medium text-indigo-700 hover:underline"
                    >
                      {partTitle(course, tab, id)}
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </PolishPage>
  );
}
