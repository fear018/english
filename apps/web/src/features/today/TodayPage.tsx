import { Link, useNavigate } from 'react-router';
import { useToday } from '../../api/progress';
import { useCreateSession } from '../../api/sessions';
import { Button, Card, EmptyState, ErrorMessage, PageHeader, Spinner } from '../../components/ui';
import { WEEKDAYS } from '../../lib/weekdays';
import { UnitProgressBars } from '../practice/PracticePage';

const PLAN_TEXT = {
  practice: { title: 'Practice day', body: 'A 15–20 minute speaking session on your unit.' },
  vlog: {
    title: 'Vlog day',
    body: 'Prepare, get an outline and record your vlog on the unit theme.',
  },
  rest: { title: 'Rest day', body: 'No session planned. A quick review keeps words fresh.' },
} as const;

/** One place to start the day (T-51). */
export function TodayPage() {
  const today = useToday();
  const create = useCreateSession();
  const navigate = useNavigate();
  const data = today.data;

  async function startPractice(unitId: string) {
    const session = await create.mutateAsync({ mode: 'practice', unitId });
    void navigate(`/practice/${session.id}`);
  }

  async function startVlog(unitId: string) {
    const session = await create.mutateAsync({ mode: 'vlog_prep', unitId });
    void navigate(`/vlog/prep/${session.id}`);
  }

  const weekday = WEEKDAYS.find((d) => d.value === data?.weekday)?.long ?? '';

  return (
    <>
      <PageHeader title="Today" subtitle={weekday} />
      {today.isLoading ? <Spinner /> : null}
      {today.error ? <ErrorMessage error={today.error} /> : null}
      {create.error ? <ErrorMessage error={create.error} /> : null}
      {data ? (
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-4">
            <Card>
              <div className="text-xs text-slate-500">Streak</div>
              <div className="mt-1 text-3xl font-semibold tabular-nums">
                {data.streakDays} <span className="text-base font-normal text-slate-500">days</span>
              </div>
            </Card>
            <Card>
              <div className="text-xs text-slate-500">Cards to review</div>
              <div className="mt-1 text-3xl font-semibold tabular-nums">{data.dueReviews}</div>
            </Card>
            <Card>
              <div className="text-xs text-slate-500">This week</div>
              <div className="mt-1 text-sm">
                {data.practicedToday ? '✓ Practised today' : 'Not practised today'}
                <br />
                {data.vlogDoneThisWeek ? '✓ Vlog recorded' : 'No vlog yet this week'}
              </div>
            </Card>
          </div>

          {data.unit ? (
            <Card>
              <div className="flex items-start justify-between gap-6">
                <div className="min-w-0 flex-1">
                  <div className="text-sm text-indigo-600">{PLAN_TEXT[data.plan].title}</div>
                  <h2 className="mt-1 text-xl font-semibold">
                    Unit {data.unit.order}: {data.unit.title}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">{PLAN_TEXT[data.plan].body}</p>
                  <div className="mt-4 max-w-md">
                    <UnitProgressBars unit={data.unit} />
                  </div>
                </div>
                <div className="flex shrink-0 flex-col gap-2">
                  {data.plan === 'vlog' ? (
                    <Button
                      onClick={() => void startVlog(data.unit?.id ?? '')}
                      disabled={create.isPending}
                    >
                      Start vlog
                    </Button>
                  ) : (
                    <Button
                      onClick={() => void startPractice(data.unit?.id ?? '')}
                      disabled={create.isPending}
                      variant={data.plan === 'practice' ? 'primary' : 'secondary'}
                    >
                      Start practice
                    </Button>
                  )}
                  {data.dueReviews > 0 ? (
                    <Link to="/review">
                      <Button variant="secondary" className="w-full">
                        Review {data.dueReviews} cards
                      </Button>
                    </Link>
                  ) : null}
                </div>
              </div>
            </Card>
          ) : (
            <EmptyState title="No curriculum loaded">
              Run pnpm curriculum:sync to load the units.
            </EmptyState>
          )}
        </div>
      ) : null}
    </>
  );
}
