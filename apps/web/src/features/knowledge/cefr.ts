import { CEFR_BANDS, type BandCounts, type CefrBand, type CefrSession } from '@engt/shared';

/** Ordinal single-hue ramp (light → dark), validated with --ordinal on the light surface. */
export const BAND_COLORS: Record<CefrBand, string> = {
  'A1-A2': '#86b6ef',
  B1: '#3987e5',
  B2: '#1c5cab',
  'C1-C2': '#0d366b',
};

export interface ShareRow {
  sessionId: string;
  label: string;
  date: string;
  mode: 'practice' | 'vlog_record';
  listed: number;
  'A1-A2': number;
  B1: number;
  B2: number;
  'C1-C2': number;
}

function total(bands: BandCounts): number {
  return CEFR_BANDS.reduce((sum, band) => sum + bands[band], 0);
}

/** Per-session shares (0..100) of distinct listed content words per band. */
export function toShareRows(sessions: CefrSession[]): ShareRow[] {
  return sessions.map((s, i) => {
    const listed = total(s.bands);
    const share = (band: CefrBand) =>
      listed > 0 ? Math.round((s.bands[band] / listed) * 1000) / 10 : 0;
    return {
      sessionId: s.sessionId,
      label: `#${i + 1}`,
      date: new Date(s.startedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      mode: s.mode,
      listed,
      'A1-A2': share('A1-A2'),
      B1: share('B1'),
      B2: share('B2'),
      'C1-C2': share('C1-C2'),
    };
  });
}

/** Share of B1-and-above words in a row, 0..100. */
export function b1Plus(row: ShareRow): number {
  return Math.round((row.B1 + row.B2 + row['C1-C2']) * 10) / 10;
}
