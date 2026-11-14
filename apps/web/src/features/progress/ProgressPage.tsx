import type { ProgressResponse } from '@engt/shared';
import { useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useProgress } from '../../api/progress';
import { Card, EmptyState, ErrorMessage, PageHeader, Spinner } from '../../components/ui';
import {
  buildRows,
  hasSeries,
  improvement,
  METRICS,
  SERIES,
  type ChartRow,
  type MetricDef,
} from './series';

interface TooltipProps {
  active: boolean | undefined;
  payload: readonly { payload?: unknown }[] | undefined;
  metric: MetricDef;
}

function ChartTooltip({ active, payload, metric }: TooltipProps) {
  const row = payload?.[0]?.payload as ChartRow | undefined;
  if (!active || !row) return null;
  const series = row.practice !== null ? SERIES.practice : SERIES.vlog;
  const value = row.practice ?? row.vlog;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
      <div className="text-slate-500">
        {row.date} · {row.unitTitle}
      </div>
      <div className="mt-1 flex items-center gap-2 text-slate-900">
        <span className="h-2 w-2 rounded-full" style={{ background: series.color }} />
        {series.label}: <b>{value === null ? '—' : metric.format(value)}</b>
      </div>
    </div>
  );
}

function MetricChart({ metric, data }: { metric: MetricDef; data: ProgressResponse }) {
  const rows = buildRows(data.points, metric.key);
  const visible = (['practice', 'vlog'] as const).filter((s) => hasSeries(rows, s));
  return (
    <Card className="p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{metric.title}</h3>
        {/* Legend: always shown for 2 series, so identity is never color alone. */}
        <div className="flex gap-3 text-xs text-slate-600">
          {visible.map((s) => (
            <span key={s} className="flex items-center gap-1.5">
              <span className="h-0.5 w-3 rounded" style={{ background: SERIES[s].color }} />
              {SERIES[s].label}
            </span>
          ))}
        </div>
      </div>
      <div className="h-44">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 6, right: 8, bottom: 0, left: -12 }}>
            <CartesianGrid stroke="#e2e8f0" strokeDasharray="0" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: '#64748b' }}
              tickLine={false}
              axisLine={{ stroke: '#cbd5e1' }}
            />
            <YAxis
              tick={{ fontSize: 11, fill: '#64748b' }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v: number) => metric.format(v)}
              width={44}
            />
            <Tooltip
              content={(props) => (
                <ChartTooltip active={props.active} payload={props.payload} metric={metric} />
              )}
              cursor={{ stroke: '#94a3b8', strokeWidth: 1 }}
            />
            {visible.map((s) => (
              <Line
                key={s}
                type="monotone"
                dataKey={s}
                name={SERIES[s].label}
                stroke={SERIES[s].color}
                strokeWidth={2}
                connectNulls
                dot={{ r: 4, strokeWidth: 2, stroke: '#ffffff', fill: SERIES[s].color }}
                activeDot={{ r: 6, strokeWidth: 2, stroke: '#ffffff' }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

function VlogComparison({ data }: { data: ProgressResponse }) {
  const cmp = data.vlogComparison;
  if (!cmp) {
    return (
      <Card>
        <h2 className="mb-1 font-semibold">First vs latest vlog</h2>
        <p className="text-sm text-slate-500">Record at least two vlogs to compare them.</p>
      </Card>
    );
  }
  return (
    <Card>
      <h2 className="mb-3 font-semibold">First vs latest vlog</h2>
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-slate-500">
          <tr>
            <th className="py-1 font-medium">Metric</th>
            <th className="font-medium">
              First · {new Date(cmp.first.startedAt).toLocaleDateString()}
            </th>
            <th className="font-medium">
              Latest · {new Date(cmp.latest.startedAt).toLocaleDateString()}
            </th>
            <th className="font-medium">Change</th>
          </tr>
        </thead>
        <tbody>
          {METRICS.map((m) => {
            const a = cmp.first.metrics[m.key];
            const b = cmp.latest.metrics[m.key];
            const delta = improvement(a, b, m.lowerIsBetter);
            return (
              <tr key={m.key} className="border-t border-slate-100">
                <td className="py-1.5">{m.title}</td>
                <td className="tabular-nums">{a === null ? '—' : m.format(a)}</td>
                <td className="tabular-nums">{b === null ? '—' : m.format(b)}</td>
                <td className="tabular-nums">
                  {delta === null ? '—' : delta === 0 ? 'same' : delta > 0 ? '▲ better' : '▼ worse'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

function DataTable({ data }: { data: ProgressResponse }) {
  return (
    <Card className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-slate-500">
          <tr>
            <th className="py-1 font-medium">Date</th>
            <th className="font-medium">Mode</th>
            <th className="font-medium">Unit</th>
            {METRICS.map((m) => (
              <th key={m.key} className="font-medium">
                {m.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.points.map((p) => (
            <tr key={p.sessionId} className="border-t border-slate-100">
              <td className="py-1.5">{new Date(p.startedAt).toLocaleDateString()}</td>
              <td>{p.mode === 'practice' ? 'Practice' : 'Vlog'}</td>
              <td>{p.unitTitle}</td>
              {METRICS.map((m) => {
                const v = p.metrics[m.key];
                return (
                  <td key={m.key} className="tabular-nums">
                    {v === null ? '—' : m.format(v)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** Progress over time (T-50). */
export function ProgressPage() {
  const progress = useProgress();
  const [view, setView] = useState<'charts' | 'table'>('charts');
  const data = progress.data;
  return (
    <>
      <PageHeader
        title="Progress"
        subtitle="Each point is one session"
        actions={
          <div className="flex rounded-lg border border-slate-300 bg-white p-0.5 text-sm">
            {(['charts', 'table'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`rounded-md px-3 py-1 capitalize ${view === v ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
              >
                {v}
              </button>
            ))}
          </div>
        }
      />
      {progress.isLoading ? <Spinner /> : null}
      {progress.error ? <ErrorMessage error={progress.error} /> : null}
      {data && data.points.length === 0 ? (
        <EmptyState title="No sessions yet">
          Finish a practice session to see your first numbers.
        </EmptyState>
      ) : null}
      {data && data.points.length > 0 ? (
        <div className="space-y-6">
          {view === 'charts' ? (
            <div className="grid grid-cols-2 gap-4">
              {METRICS.map((m) => (
                <MetricChart key={m.key} metric={m} data={data} />
              ))}
            </div>
          ) : (
            <DataTable data={data} />
          )}
          <VlogComparison data={data} />
        </div>
      ) : null}
    </>
  );
}
