import type { ProgressPoint, SessionMetrics } from '@engt/shared';

export type MetricKey =
  | 'estimatedBand'
  | 'monologueWords'
  | 'avgAnswerWords'
  | 'wpm'
  | 'uniqueLemmas'
  | 'errorsPer100'
  | 'l3Share'
  | 'targetAccuracy';

export interface MetricDef {
  key: MetricKey;
  title: string;
  /** Formats a value for axis, tooltip and table. */
  format: (value: number) => string;
  /** Whether lower is better (for the comparison arrow). */
  lowerIsBetter: boolean;
  /** 0 means "not measured" (e.g. no Part 2 talk in vlog sessions): shown as a gap. */
  zeroIsMissing?: boolean;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

export const METRICS: MetricDef[] = [
  {
    key: 'estimatedBand',
    title: 'Speaking band (IELTS-style estimate)',
    format: (v) => v.toFixed(1),
    lowerIsBetter: false,
  },
  {
    key: 'monologueWords',
    title: 'Words in the Part 2 talk',
    format: (v) => String(Math.round(v)),
    lowerIsBetter: false,
    zeroIsMissing: true,
  },
  {
    key: 'avgAnswerWords',
    title: 'Words per answer',
    format: (v) => v.toFixed(1),
    lowerIsBetter: false,
  },
  {
    key: 'wpm',
    title: 'Words per minute',
    format: (v) => String(Math.round(v)),
    lowerIsBetter: false,
  },
  {
    key: 'uniqueLemmas',
    title: 'Different words used',
    format: (v) => String(Math.round(v)),
    lowerIsBetter: false,
  },
  {
    key: 'errorsPer100',
    title: 'Errors per 100 words',
    format: (v) => v.toFixed(1),
    lowerIsBetter: true,
  },
  { key: 'l3Share', title: 'Full-sentence hint share', format: pct, lowerIsBetter: true },
  { key: 'targetAccuracy', title: 'Grammar target accuracy', format: pct, lowerIsBetter: false },
];

/** Series colors: categorical slots 1 and 2 of the validated palette (light surface). */
export const SERIES = {
  practice: { label: 'Practice', color: '#2a78d6' },
  vlog: { label: 'Vlog', color: '#eb6834' },
} as const;

export interface ChartRow {
  sessionId: string;
  label: string;
  date: string;
  unitTitle: string;
  practice: number | null;
  vlog: number | null;
}

function metricValue(metrics: SessionMetrics, key: MetricKey): number | null {
  const value = metrics[key];
  if (value === 0 && METRICS.find((m) => m.key === key)?.zeroIsMissing) return null;
  return value;
}

/** One row per session in time order; the value sits in the column of its mode. */
export function buildRows(points: ProgressPoint[], key: MetricKey): ChartRow[] {
  return points.map((point, index) => {
    const value = metricValue(point.metrics, key);
    const date = new Date(point.startedAt);
    return {
      sessionId: point.sessionId,
      label: `#${index + 1}`,
      date: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      unitTitle: point.unitTitle,
      practice: point.mode === 'practice' ? value : null,
      vlog: point.mode === 'vlog_record' ? value : null,
    };
  });
}

export function hasSeries(rows: ChartRow[], series: 'practice' | 'vlog'): boolean {
  return rows.some((row) => row[series] !== null);
}

/** Change from first to latest, signed so that positive = improvement. */
export function improvement(
  first: number | null,
  latest: number | null,
  lowerIsBetter: boolean,
): number | null {
  if (first === null || latest === null) return null;
  return lowerIsBetter ? first - latest : latest - first;
}
