import type { PolishGroup, PolishLevel } from '@engt/shared';
import { Line, PolishPage } from './PolishPage';

function GroupSection({ group }: { group: PolishGroup }) {
  return (
    <section id={group.id} className="mb-8 scroll-mt-4">
      <h2 className="mb-1 font-semibold">
        {group.title} <span className="font-normal text-slate-400">({group.items.length})</span>
      </h2>
      {group.note ? <p className="mb-2 text-sm text-slate-500">{group.note}</p> : null}
      <ul className="rounded-xl border border-slate-200 bg-white shadow-sm">
        {group.items.map(({ line, example }) => (
          <li key={line.pl} className="border-b border-slate-100 px-5 py-2.5 last:border-0">
            <Line line={line} />
            {example ? (
              <div className="mt-1 ml-8 text-sm">
                <Line line={example} />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

const groupList = (groups: PolishGroup[]) =>
  groups.map((group) => <GroupSection key={group.id} group={group} />);

/** Words by theme. */
export function PolishWordsPage({ level }: { level: PolishLevel }) {
  return (
    <PolishPage
      level={level}
      title="Слова"
      subtitle="Слова по темам. Нажми 🔊, послушай и повтори вслух."
    >
      {(course) => groupList(course.words)}
    </PolishPage>
  );
}

/** Ready-made phrases by situation. */
export function PolishPhrasesPage({ level }: { level: PolishLevel }) {
  return (
    <PolishPage
      level={level}
      title="Фразы"
      subtitle="Готовые фразы на каждый день. Учи целиком, грамматику разбирать не нужно."
    >
      {(course) => groupList(course.phrases)}
    </PolishPage>
  );
}
