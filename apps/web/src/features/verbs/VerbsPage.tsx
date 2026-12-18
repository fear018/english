import type { VerbEntry } from '@engt/shared';
import { useVerbs } from '../../api/library';
import { ErrorMessage, PageHeader, Spinner } from '../../components/ui';

function VerbSection({ title, verbs }: { title: string; verbs: VerbEntry[] }) {
  return (
    <section className="mb-8">
      <h2 className="mb-2 font-semibold">
        {title} <span className="font-normal text-slate-400">({verbs.length})</span>
      </h2>
      <ul className="rounded-xl border border-slate-200 bg-white shadow-sm">
        {verbs.map((v) => (
          <li key={v.verb} className="border-b border-slate-100 px-5 py-3 last:border-0">
            <div>
              <b className="font-semibold">{v.verb}</b> — {v.ru}
            </div>
            <div className="mt-0.5 text-sm text-slate-500">{v.example}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Common verbs with a translation and one example: first IT, then everyday life. */
export function VerbsPage() {
  const verbs = useVerbs();
  return (
    <>
      <PageHeader
        title="Verbs"
        subtitle="Verbs you need at work in IT, then verbs of everyday life. The most common ones come first."
      />
      {verbs.isLoading ? <Spinner /> : null}
      {verbs.error ? <ErrorMessage error={verbs.error} /> : null}
      {verbs.data ? (
        <>
          <VerbSection title="IT" verbs={verbs.data.it} />
          <VerbSection title="Everyday life" verbs={verbs.data.everyday} />
        </>
      ) : null}
    </>
  );
}
