import type { CollocationGroup, CollocationLevel } from '@engt/shared';
import { useCollocations } from '../../api/library';
import { ErrorMessage, PageHeader, Spinner } from '../../components/ui';

const LEVEL_STYLE: Record<CollocationLevel, string> = {
  B1: 'bg-sky-100 text-sky-700',
  B2: 'bg-indigo-100 text-indigo-700',
  C1: 'bg-violet-100 text-violet-700',
};

function GroupSection({ group }: { group: CollocationGroup }) {
  return (
    <section className="mb-8">
      <h2 className="mb-1 font-semibold">
        {group.title} <span className="font-normal text-slate-400">({group.items.length})</span>
      </h2>
      {group.note ? <p className="mb-2 text-sm text-slate-500">{group.note}</p> : null}
      <ul className="rounded-xl border border-slate-200 bg-white shadow-sm">
        {group.items.map((c) => (
          <li key={c.text} className="border-b border-slate-100 px-5 py-3 last:border-0">
            <div className="flex items-baseline gap-2">
              <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${LEVEL_STYLE[c.level]}`}>
                {c.level}
              </span>
              <span>
                <b className="font-semibold">{c.text}</b> — {c.ru}
              </span>
              {c.wrong ? (
                <span className="text-sm text-rose-600">
                  not <s>{c.wrong}</s>
                </span>
              ) : null}
            </div>
            <div className="mt-0.5 text-sm text-slate-500">{c.example}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Everyday collocations, B1 to C1, by group, each with a translation and one example. */
export function CollocationsPage() {
  const collocations = useCollocations();
  return (
    <>
      <PageHeader
        title="Collocations"
        subtitle="Words that go together in everyday American English. Red shows the usual mistake."
      />
      {collocations.isLoading ? <Spinner /> : null}
      {collocations.error ? <ErrorMessage error={collocations.error} /> : null}
      {collocations.data
        ? collocations.data.groups.map((group) => <GroupSection key={group.id} group={group} />)
        : null}
    </>
  );
}
