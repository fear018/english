import {
  CEFR_LEVEL_LIST,
  type CefrLevelValue,
  type GrammarStatus,
  type KnowledgeResponse,
  type ProfileGrammarItem,
} from '@engt/shared';
import { useState } from 'react';
import { Card } from '../../components/ui';

type Profile = KnowledgeResponse['profile'];

const STATUS_STYLE: Record<GrammarStatus, { icon: string; label: string; style: string }> = {
  mastered: { icon: '✓', label: 'Mastered', style: 'bg-emerald-50 text-emerald-700' },
  practising: { icon: '●', label: 'Practising', style: 'bg-amber-50 text-amber-800' },
  not_started: { icon: '○', label: 'Not yet', style: 'bg-slate-100 text-slate-500' },
};

const SOURCE_LABEL: Record<string, string> = {
  egp: 'Cambridge EGP',
  core_inventory: 'Core Inventory',
  cefrj: 'CEFR-J',
  editorial: 'level assigned by the app',
};

/** "TENSE/ASPECT: PAST (BE)" → "Tense/aspect: past (be)"; keeps short items like "I am". */
export function prettyItemName(name: string): string {
  const letters = name.replace(/[^A-Za-z]/g, '');
  if (letters.length < 6 || letters !== letters.toUpperCase()) return name;
  const lower = name.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function counts(items: ProfileGrammarItem[]) {
  return {
    total: items.length,
    mastered: items.filter((i) => i.status === 'mastered').length,
    practising: items.filter((i) => i.status === 'practising').length,
  };
}

function LevelBar({
  mastered,
  practising,
  total,
}: {
  mastered: number;
  practising: number;
  total: number;
}) {
  const pct = (n: number) => (total > 0 ? (n / total) * 100 : 0);
  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
      <div className="bg-emerald-500" style={{ width: `${pct(mastered)}%` }} />
      <div className="bg-amber-400" style={{ width: `${pct(practising)}%` }} />
    </div>
  );
}

/** Grammar A1–C2: overview per level, then the items of the selected level by category. */
export function GrammarProfile({ profile }: { profile: Profile }) {
  const [level, setLevel] = useState<CefrLevelValue>('B1');
  const spoken = profile.grammar.filter((g) => g.register === 'spoken');
  const formal = profile.grammar.filter((g) => g.register === 'formal');
  const byLevel = CEFR_LEVEL_LIST.map((l) => ({
    level: l,
    ...counts(spoken.filter((g) => g.level === l)),
  }));
  const items = spoken.filter((g) => g.level === level);
  const categories = [...new Set(items.map((i) => i.category))];

  return (
    <Card>
      <h2 className="mb-1 font-semibold">Grammar A1–C2</h2>
      <p className="mb-4 text-sm text-slate-500">
        {profile.grammar.length} grammar points with CEFR levels (Cambridge English Grammar Profile
        where available). After each session the app checks which ones you used; a point is mastered
        after {profile.masteredAt} correct uses.
      </p>

      <div className="mb-5 grid grid-cols-6 gap-2" role="tablist">
        {byLevel.map((row) => (
          <button
            key={row.level}
            type="button"
            role="tab"
            aria-selected={row.level === level}
            onClick={() => setLevel(row.level)}
            className={`rounded-lg border px-3 py-2 text-left ${
              row.level === level
                ? 'border-indigo-500 bg-indigo-50'
                : 'border-slate-200 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-baseline justify-between">
              <span className="font-semibold">{row.level}</span>
              <span className="text-xs text-slate-500 tabular-nums">
                {row.mastered}/{row.total}
              </span>
            </div>
            <div className="mt-1.5">
              <LevelBar mastered={row.mastered} practising={row.practising} total={row.total} />
            </div>
          </button>
        ))}
      </div>
      <div className="mb-3 flex gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-3 rounded-sm bg-emerald-500" /> Mastered
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-3 rounded-sm bg-amber-400" /> Practising
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-3 rounded-sm bg-slate-200" /> Not yet
        </span>
      </div>

      {categories.map((category) => (
        <div key={category} className="mb-3">
          <h3 className="mt-4 mb-1 text-xs font-semibold tracking-wide text-slate-400 uppercase">
            {category}
          </h3>
          <ul className="divide-y divide-slate-100">
            {items
              .filter((i) => i.category === category)
              .map((item) => {
                const status = STATUS_STYLE[item.status];
                return (
                  <li key={item.code} className="flex items-start gap-3 py-2 text-sm">
                    <span
                      className={`mt-0.5 w-24 shrink-0 rounded-full px-2 py-0.5 text-center text-xs ${status.style}`}
                    >
                      {status.icon} {status.label}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div>{prettyItemName(item.name)}</div>
                      {item.lastExcerpt ? (
                        <div className="text-xs text-slate-500 italic">“{item.lastExcerpt}”</div>
                      ) : null}
                    </div>
                    <div className="shrink-0 text-right text-xs text-slate-400">
                      {item.total > 0 ? (
                        <div className="tabular-nums text-slate-600">
                          {item.correct}/{item.total} correct
                        </div>
                      ) : null}
                      <div>{SOURCE_LABEL[item.levelSource] ?? item.levelSource}</div>
                    </div>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
      {formal.length > 0 ? (
        <details className="mt-6 rounded-lg border border-slate-200 px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium text-slate-600">
            Formal or British grammar, not needed for speaking ({formal.length})
          </summary>
          <p className="mt-2 text-xs text-slate-500">
            You may see these in books or formal writing. In everyday American speech people say
            something simpler instead.
          </p>
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {formal.map((item) => (
              <li key={item.code} className="flex items-start justify-between gap-4 py-2">
                <span className="text-slate-500">
                  {prettyItemName(item.name)} <span className="text-xs">({item.level})</span>
                </span>
                {item.spokenAlternative ? (
                  <span className="text-right text-slate-800">
                    <span className="text-xs text-slate-400">Say instead: </span>
                    {item.spokenAlternative}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Card>
  );
}

/** Vocabulary A1–C2: how many words of each level you have used, out of the list. */
export function VocabularyByLevel({ profile }: { profile: Profile }) {
  const max = Math.max(1, ...profile.vocab.map((v) => v.used));
  return (
    <Card>
      <h2 className="mb-1 font-semibold">Vocabulary A1–C2</h2>
      <p className="mb-4 text-sm text-slate-500">
        Different words you have used in all sessions, by CEFR level (Oxford 5000 levels first, then
        the CEFR-J and Octanove lists;{' '}
        {profile.vocab.reduce((s, v) => s + v.listSize, 0).toLocaleString()} words).
      </p>
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-slate-500">
          <tr>
            <th className="w-12 py-1 font-medium">Level</th>
            <th className="font-medium">Your words</th>
            <th className="w-40 font-medium">Of the list</th>
          </tr>
        </thead>
        <tbody>
          {profile.vocab.map((row) => (
            <tr key={row.level} className="border-t border-slate-100 align-top">
              <td className="py-2 font-semibold">{row.level}</td>
              <td className="py-2">
                <div className="flex items-center gap-3">
                  <div className="h-2 w-48 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-500"
                      style={{ width: `${(row.used / max) * 100}%` }}
                    />
                  </div>
                  <span className="tabular-nums">{row.used}</span>
                </div>
                {row.sample.length > 0 ? (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {row.sample.map((word) => (
                      <span
                        key={word}
                        className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600"
                      >
                        {word}
                      </span>
                    ))}
                  </div>
                ) : null}
              </td>
              <td className="py-2 text-slate-500 tabular-nums">
                {row.used} / {row.listSize.toLocaleString()} (
                {row.listSize > 0 ? ((row.used / row.listSize) * 100).toFixed(1) : '0'}%)
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** Progress against the Oxford 3000 / 5000: words you have used, by level. */
export function OxfordProgressCard({ oxford }: { oxford: NonNullable<Profile['oxford']> }) {
  return (
    <Card>
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="font-semibold">Oxford 5000</h2>
          <p className="text-sm text-slate-500">
            The most important English words, A1–C1 (Oxford 3000 up to B2, plus 2000 more at B2–C1).
            Words you have said at least once in any session.
          </p>
        </div>
        <div className="text-right">
          <div className="text-2xl font-semibold tabular-nums">{oxford.used.toLocaleString()}</div>
          <div className="text-xs text-slate-500">of {oxford.total.toLocaleString()} used</div>
        </div>
      </div>
      <ul className="space-y-2.5">
        {oxford.levels.map((row) => {
          const share = row.listSize > 0 ? row.used / row.listSize : 0;
          return (
            <li key={row.level} className="text-sm">
              <div className="flex justify-between">
                <span className="font-semibold">{row.level}</span>
                <span className="text-slate-500 tabular-nums">
                  {row.used} / {row.listSize} ({Math.round(share * 100)}%)
                </span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-indigo-500"
                  style={{ width: `${Math.min(100, share * 100)}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
