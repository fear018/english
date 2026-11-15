import {
  CEFR_BANDS,
  type CardStrength,
  type GrammarStatus,
  type KnowledgeGrammar,
  type KnowledgeResponse,
  type KnowledgeWord,
} from '@engt/shared';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useKnowledge } from '../../api/knowledge';
import { Card, EmptyState, ErrorMessage, PageHeader, Spinner } from '../../components/ui';
import { b1Plus, BAND_COLORS, toShareRows, type ShareRow } from './cefr';
import { GrammarProfile, OxfordProgressCard, VocabularyByLevel } from './ProfileSections';

/* ---------- shared bits ---------- */

/** Status always has an icon and a label, never color alone. */
const STATUS: Record<GrammarStatus, { label: string; icon: string; style: string }> = {
  mastered: { label: 'Mastered', icon: '✓', style: 'bg-emerald-50 text-emerald-700' },
  practising: { label: 'Practising', icon: '●', style: 'bg-amber-50 text-amber-800' },
  not_started: { label: 'Not started', icon: '○', style: 'bg-slate-100 text-slate-500' },
};

const STRENGTH: Record<CardStrength, { label: string; style: string }> = {
  known: { label: 'Known', style: 'bg-emerald-50 text-emerald-700' },
  learning: { label: 'Learning', style: 'bg-amber-50 text-amber-800' },
  new: { label: 'New', style: 'bg-slate-100 text-slate-500' },
};

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card className="p-4">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {sub ? <div className="text-xs text-slate-400">{sub}</div> : null}
    </Card>
  );
}

function groupByUnit<T extends { unitId: string; unitOrder: number; unitTitle: string }>(
  items: T[],
) {
  const groups = new Map<string, { order: number; title: string; items: T[] }>();
  for (const item of items) {
    const group = groups.get(item.unitId) ?? {
      order: item.unitOrder,
      title: item.unitTitle,
      items: [],
    };
    group.items.push(item);
    groups.set(item.unitId, group);
  }
  return [...groups.values()].sort((a, b) => a.order - b.order);
}

/* ---------- grammar map ---------- */

function GrammarRow({ target }: { target: KnowledgeGrammar }) {
  const [open, setOpen] = useState(false);
  const status = STATUS[target.status];
  const progress = Math.min(100, (target.correct / target.required) * 100);
  return (
    <li className="py-3">
      <div className="flex items-start gap-4">
        <span
          className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${status.style}`}
        >
          {status.icon} {status.label}
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-medium">{target.name}</div>
          <div className="text-xs text-slate-500">{target.reference}</div>
          <div className="mt-2 flex items-center gap-3">
            <div className="h-1.5 w-40 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-500"
                style={{ width: `${progress}%` }}
              />
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {Math.min(target.correct, target.required)} / {target.required} correct
              {target.accuracy !== null
                ? ` · ${Math.round(target.accuracy * 100)}% accuracy over ${target.total} uses`
                : ''}
            </span>
          </div>
        </div>
        {target.examples.length > 0 ? (
          <button
            type="button"
            className="shrink-0 text-xs text-indigo-600"
            onClick={() => setOpen((o) => !o)}
          >
            {open ? 'Hide' : 'Your sentences'}
          </button>
        ) : null}
      </div>
      {open ? (
        <ul className="mt-2 ml-28 space-y-1 text-sm">
          {target.examples.map((e, i) => (
            <li key={i} className={e.correct ? 'text-slate-700' : 'text-red-600'}>
              {e.correct ? '✓' : '✗'} “{e.excerpt}”
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function GrammarMap({ grammar }: { grammar: KnowledgeGrammar[] }) {
  return (
    <Card>
      <h2 className="mb-1 font-semibold">Grammar map</h2>
      <p className="mb-3 text-sm text-slate-500">
        A grammar point is mastered after it was used correctly enough times in practice.
      </p>
      {groupByUnit(grammar).map((group) => (
        <div key={group.title} className="mb-2">
          <h3 className="mt-3 text-xs font-semibold tracking-wide text-slate-400 uppercase">
            Unit {group.order} · {group.title}
          </h3>
          <ul className="divide-y divide-slate-100">
            {group.items.map((t) => (
              <GrammarRow key={t.id} target={t} />
            ))}
          </ul>
        </div>
      ))}
    </Card>
  );
}

/* ---------- vocabulary ---------- */

function Vocabulary({ words }: { words: KnowledgeWord[] }) {
  const [filter, setFilter] = useState<'all' | 'used' | 'unused'>('all');
  const shown = words.filter((w) =>
    filter === 'all' ? true : filter === 'used' ? w.uses > 0 : w.uses === 0,
  );
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">Unit vocabulary</h2>
        <div className="flex rounded-lg border border-slate-300 p-0.5 text-xs">
          {(['all', 'used', 'unused'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-md px-2.5 py-1 capitalize ${filter === f ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
            >
              {f === 'unused' ? 'Not used yet' : f}
            </button>
          ))}
        </div>
      </div>
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-slate-500">
          <tr>
            <th className="py-1 font-medium">Word</th>
            <th className="font-medium">Unit</th>
            <th className="font-medium">CEFR</th>
            <th className="font-medium">Used</th>
            <th className="font-medium">Your last sentence</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((w) => (
            <tr key={w.id} className="border-t border-slate-100 align-top">
              <td className="py-1.5">
                <span className="font-medium">{w.lemma}</span>{' '}
                <span className="text-xs text-slate-400">{w.pos.replace('_', ' ')}</span>
              </td>
              <td className="text-slate-500">{w.unitOrder}</td>
              <td>
                {w.level ? (
                  <span className="rounded bg-slate-100 px-1.5 text-xs">{w.level}</span>
                ) : (
                  <span className="text-slate-300">—</span>
                )}
              </td>
              <td className="tabular-nums">
                {w.uses > 0 ? `${w.uses}×` : <span className="text-slate-400">not yet</span>}
              </td>
              <td className="text-slate-500 italic">{w.lastExcerpt ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function ReviewWords({ cards }: { cards: KnowledgeResponse['cards'] }) {
  return (
    <Card>
      <h2 className="mb-1 font-semibold">Words in review</h2>
      <p className="mb-3 text-sm text-slate-500">
        Known = you remember it for 3+ weeks between reviews.
      </p>
      {cards.length === 0 ? (
        <p className="text-sm text-slate-500">Add new words from your session reports.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2">
          {cards.map((c) => (
            <li
              key={c.id}
              className="flex items-start justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2"
            >
              <div className="min-w-0">
                <div className="font-medium">{c.word}</div>
                <div className="truncate text-xs text-slate-500">{c.meaning}</div>
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${STRENGTH[c.strength].style}`}
              >
                {STRENGTH[c.strength].label}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ---------- CEFR range ---------- */

function CefrTooltip({
  active,
  payload,
}: {
  active: boolean | undefined;
  payload: readonly { payload?: unknown }[] | undefined;
}) {
  const row = payload?.[0]?.payload as ShareRow | undefined;
  if (!active || !row) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
      <div className="mb-1 text-slate-500">
        {row.date} · {row.mode === 'practice' ? 'Practice' : 'Vlog'} · {row.listed} listed words
      </div>
      {[...CEFR_BANDS].reverse().map((band) => (
        <div key={band} className="flex items-center gap-2 text-slate-800">
          <span className="h-2 w-2 rounded-sm" style={{ background: BAND_COLORS[band] }} />
          {band}: <b className="tabular-nums">{row[band]}%</b>
        </div>
      ))}
    </div>
  );
}

function CefrRange({ cefr }: { cefr: KnowledgeResponse['cefr'] }) {
  if (!cefr.available) {
    return (
      <Card>
        <h2 className="mb-1 font-semibold">Vocabulary level (CEFR)</h2>
        <p className="text-sm text-slate-600">
          Load the CEFR word lists (A1–C2) to see which share of your spoken vocabulary is B1, B2
          and above, and how it grows:
        </p>
        <pre className="mt-2 rounded-lg bg-slate-900 px-3 py-2 text-xs text-slate-100">
          pnpm profiles:import
        </pre>
      </Card>
    );
  }
  const rows = toShareRows(cefr.sessions);
  const first = rows[0];
  const latest = rows.at(-1);
  return (
    <Card>
      <div className="mb-3 flex items-end justify-between gap-6">
        <div>
          <h2 className="font-semibold">Vocabulary level (CEFR)</h2>
          <p className="text-sm text-slate-500">
            Share of the different words you used in each session, by level.
          </p>
        </div>
        {first && latest ? (
          <div className="text-right">
            <div className="text-xs text-slate-500">B1 and above</div>
            <div className="text-2xl font-semibold tabular-nums">{b1Plus(latest)}%</div>
            {rows.length > 1 ? (
              <div className="text-xs text-slate-500 tabular-nums">
                first session: {b1Plus(first)}%
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">Finish a session to see your first result.</p>
      ) : (
        <>
          <div className="mb-2 flex gap-4 text-xs text-slate-600">
            {CEFR_BANDS.map((band) => (
              <span key={band} className="flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ background: BAND_COLORS[band] }}
                />
                {band}
              </span>
            ))}
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={rows}
                margin={{ top: 4, right: 8, bottom: 0, left: -12 }}
                barCategoryGap="30%"
              >
                <CartesianGrid stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickLine={false}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tickFormatter={(v: number) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickLine={false}
                  axisLine={false}
                  width={44}
                />
                <Tooltip
                  cursor={{ fill: '#f1f5f9' }}
                  content={(props) => <CefrTooltip active={props.active} payload={props.payload} />}
                />
                {CEFR_BANDS.map((band, i) => (
                  <Bar
                    key={band}
                    dataKey={band}
                    stackId="cefr"
                    fill={BAND_COLORS[band]}
                    stroke="#ffffff"
                    strokeWidth={2}
                    isAnimationActive={false}
                    radius={i === CEFR_BANDS.length - 1 ? [4, 4, 0, 0] : 0}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </Card>
  );
}

/* ---------- page ---------- */

/** Grammar and vocabulary progress across all units. */
export function KnowledgePage() {
  const knowledge = useKnowledge();
  const data = knowledge.data;
  return (
    <>
      <PageHeader
        title="Grammar & Words"
        subtitle="What you have practised and mastered across all units"
      />
      {knowledge.isLoading ? <Spinner /> : null}
      {knowledge.error ? <ErrorMessage error={knowledge.error} /> : null}
      {data && data.grammar.length === 0 ? (
        <EmptyState title="No curriculum loaded">Run pnpm curriculum:sync first.</EmptyState>
      ) : null}
      {data && data.grammar.length > 0 ? (
        <div className="space-y-6">
          <div className="grid grid-cols-4 gap-4">
            <Stat
              label="Grammar mastered"
              value={`${data.grammar.filter((g) => g.status === 'mastered').length} / ${data.grammar.length}`}
              sub={`${data.grammar.filter((g) => g.status === 'practising').length} in progress`}
            />
            <Stat
              label="Oxford 5000 words used"
              value={
                data.profile.oxford
                  ? `${data.profile.oxford.used} / ${data.profile.oxford.total.toLocaleString()}`
                  : '—'
              }
              sub={
                data.profile.oxford
                  ? `unit target words: ${data.words.filter((w) => w.uses > 0).length} / ${data.words.length}`
                  : 'run pnpm profiles:import'
              }
            />
            <Stat
              label="Review words known"
              value={`${data.cards.filter((c) => c.strength === 'known').length} / ${data.cards.length}`}
            />
            <Stat
              label="B1+ vocabulary"
              value={(() => {
                const last = toShareRows(data.cefr.sessions).at(-1);
                return last ? `${b1Plus(last)}%` : '—';
              })()}
              sub={data.cefr.available ? 'latest session' : 'run pnpm profiles:import'}
            />
          </div>
          {data.profile.available ? (
            <>
              <GrammarProfile profile={data.profile} />
              {data.profile.oxford ? <OxfordProgressCard oxford={data.profile.oxford} /> : null}
              <VocabularyByLevel profile={data.profile} />
            </>
          ) : (
            <Card>
              <h2 className="mb-1 font-semibold">Grammar and vocabulary A1–C2</h2>
              <p className="text-sm text-slate-600">Load the CEFR profiles once:</p>
              <pre className="mt-2 rounded-lg bg-slate-900 px-3 py-2 text-xs text-slate-100">
                pnpm profiles:import
              </pre>
            </Card>
          )}
          <GrammarMap grammar={data.grammar} />
          <CefrRange cefr={data.cefr} />
          <Vocabulary words={data.words} />
          <ReviewWords cards={data.cards} />
        </div>
      ) : null}
    </>
  );
}
