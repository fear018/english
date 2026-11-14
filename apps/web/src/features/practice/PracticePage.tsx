import type { UnitSummary } from '@engt/shared';
import { useNavigate } from 'react-router';
import { useCreateSession } from '../../api/sessions';
import { useUnits } from '../../api/units';
import { Button, Card, EmptyState, ErrorMessage, PageHeader, Spinner } from '../../components/ui';

export function UnitProgressBars({ unit }: { unit: UnitSummary }) {
  const req = unit.requirements;
  const grammarMin = Math.min(
    ...unit.grammarTargets.map((g) => unit.progress.grammarCorrect[g.id] ?? 0),
  );
  const rows = [
    {
      label: 'Grammar (weakest target)',
      value: Math.min(grammarMin, req.grammarCorrectMin),
      max: req.grammarCorrectMin,
      text: `${Math.min(grammarMin, req.grammarCorrectMin)} / ${req.grammarCorrectMin} correct`,
    },
    {
      label: 'Words used',
      value: unit.progress.vocabCoverage,
      max: req.vocabCoverageMin,
      text: `${Math.round(unit.progress.vocabCoverage * 100)}% of ${Math.round(req.vocabCoverageMin * 100)}%`,
    },
    {
      label: 'Practice sessions',
      value: Math.min(unit.progress.practiceSessions, req.practiceSessionsMin),
      max: req.practiceSessionsMin,
      text: `${unit.progress.practiceSessions} / ${req.practiceSessionsMin}`,
    },
  ];
  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <div key={row.label}>
          <div className="flex justify-between text-xs text-slate-500">
            <span>{row.label}</span>
            <span>{row.text}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-indigo-500"
              style={{ width: `${Math.min(100, (row.value / row.max) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

const STATUS_STYLE = {
  active: 'bg-indigo-100 text-indigo-700',
  completed: 'bg-emerald-100 text-emerald-700',
  locked: 'bg-slate-100 text-slate-500',
} as const;

export function PracticePage() {
  const units = useUnits();
  const create = useCreateSession();
  const navigate = useNavigate();

  async function start(unitId: string) {
    const session = await create.mutateAsync({ mode: 'practice', unitId });
    void navigate(`/practice/${session.id}`);
  }

  return (
    <>
      <PageHeader
        title="Practice"
        subtitle="Warm-up drill, then a free conversation on the unit topic"
      />
      {units.isLoading ? <Spinner /> : null}
      {units.error ? <ErrorMessage error={units.error} /> : null}
      {create.error ? <ErrorMessage error={create.error} /> : null}
      {units.data && units.data.units.length === 0 ? (
        <EmptyState title="No units yet">
          Run pnpm curriculum:sync to load the curriculum.
        </EmptyState>
      ) : null}
      <div className="space-y-4">
        {units.data?.units.map((unit) => (
          <Card key={unit.id} className={unit.status === 'locked' ? 'opacity-60' : ''}>
            <div className="flex items-start justify-between gap-6">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-3">
                  <span className="text-sm text-slate-400">Unit {unit.order}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[unit.status]}`}
                  >
                    {unit.status}
                  </span>
                </div>
                <h2 className="mt-1 text-lg font-semibold">{unit.title}</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {unit.grammarTargets.map((g) => g.name).join(' · ')} · {unit.vocabCount} words
                </p>
                {unit.status !== 'locked' ? (
                  <div className="mt-4 max-w-md">
                    <UnitProgressBars unit={unit} />
                  </div>
                ) : null}
              </div>
              <Button
                onClick={() => void start(unit.id)}
                disabled={unit.status === 'locked' || create.isPending}
              >
                Start practice
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
