import { Link, useNavigate } from 'react-router';
import { useCreateSession } from '../../api/sessions';
import { useUnits } from '../../api/units';
import { useVlogs } from '../../api/vlog';
import { Button, Card, EmptyState, ErrorMessage, PageHeader, Spinner } from '../../components/ui';

function formatDuration(ms: number | null): string {
  if (ms === null) return '—';
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Vlog home: start a new vlog (prep → outline → record) and the vlog library (T-49). */
export function VlogPage() {
  const units = useUnits();
  const vlogs = useVlogs();
  const create = useCreateSession();
  const navigate = useNavigate();
  const available = units.data?.units.filter((u) => u.status !== 'locked') ?? [];
  const current = available.find((u) => u.status === 'active') ?? available.at(-1);

  async function startPrep(unitId: string) {
    const session = await create.mutateAsync({ mode: 'vlog_prep', unitId });
    void navigate(`/vlog/prep/${session.id}`);
  }

  return (
    <>
      <PageHeader
        title="Vlog"
        subtitle="Prepare, get an outline, then record with a live co-host"
      />
      {create.error ? <ErrorMessage error={create.error} /> : null}
      <Card className="mb-8">
        {units.isLoading ? <Spinner /> : null}
        {current ? (
          <div className="flex items-center justify-between gap-6">
            <div>
              <div className="text-sm text-slate-500">
                Unit {current.order} · {current.title}
              </div>
              <h2 className="mt-1 text-lg font-semibold">{current.vlogTheme}</h2>
              <ol className="mt-3 flex gap-6 text-sm text-slate-500">
                <li>1. Prep questions</li>
                <li>2. Outline</li>
                <li>3. Record</li>
              </ol>
            </div>
            <Button onClick={() => void startPrep(current.id)} disabled={create.isPending}>
              New vlog
            </Button>
          </div>
        ) : units.data ? (
          <EmptyState title="No unit available">Run pnpm curriculum:sync first.</EmptyState>
        ) : null}
      </Card>

      <h2 className="mb-3 font-semibold">Your vlogs</h2>
      {vlogs.isLoading ? <Spinner /> : null}
      {vlogs.error ? <ErrorMessage error={vlogs.error} /> : null}
      {vlogs.data?.vlogs.length === 0 ? <EmptyState title="No vlogs yet" /> : null}
      <div className="space-y-2">
        {vlogs.data?.vlogs.map((v) => (
          <Link
            key={v.sessionId}
            to={v.status === 'active' ? `/vlog/record/${v.sessionId}` : `/vlog/${v.sessionId}`}
            className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-5 py-3 hover:border-indigo-300"
          >
            <div>
              <div className="font-medium">{v.unitTitle}</div>
              <div className="text-xs text-slate-500">{new Date(v.startedAt).toLocaleString()}</div>
            </div>
            <div className="flex items-center gap-4 text-sm text-slate-500">
              <span>{formatDuration(v.recording?.durationMs ?? null)}</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">
                {v.status === 'active' ? 'in progress' : (v.analysisStatus ?? 'no analysis')}
              </span>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
