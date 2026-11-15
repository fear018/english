import { LEVELS, settingsSchema, type CorrectionMode, type Settings } from '@engt/shared';
import { useState } from 'react';
import { useSettings, useUpdateSettings } from '../../api/settings';
import { Button, Card, ErrorMessage, PageHeader, Spinner } from '../../components/ui';
import { WEEKDAYS, toggleDay } from '../../lib/weekdays';

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      {hint ? <span className="ml-2 text-xs text-slate-400">{hint}</span> : null}
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

const CORRECTION_OPTIONS: { value: CorrectionMode; label: string; description: string }[] = [
  {
    value: 'repeat',
    label: 'Fix and repeat',
    description: 'The chat pauses, you see the corrected sentence and say it again out loud.',
  },
  {
    value: 'show',
    label: 'Show only',
    description: 'You see the corrected sentence, the chat keeps going.',
  },
  {
    value: 'off',
    label: 'Off',
    description: 'No corrections during the chat, only in the report.',
  },
];

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100';

function SettingsForm({ initial }: { initial: Settings }) {
  const [form, setForm] = useState<Settings>(initial);
  const update = useUpdateSettings();
  const parsed = settingsSchema.safeParse(form);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);

  function set<K extends keyof Settings>(key: K, value: Settings[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <form
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (parsed.success) update.mutate(parsed.data);
      }}
    >
      <Card className="space-y-5">
        <h2 className="font-semibold">Learning</h2>
        <Field label="Level">
          <div className="flex gap-2">
            {LEVELS.map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => set('level', level)}
                className={`rounded-lg border px-4 py-2 text-sm font-medium ${
                  form.level === level
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                    : 'border-slate-300 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {level}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Co-host style" hint="How the AI partner should talk to you">
          <textarea
            className={`${inputClass} min-h-20`}
            value={form.cohostStyle}
            maxLength={500}
            onChange={(e) => set('cohostStyle', e.target.value)}
          />
        </Field>
      </Card>

      <Card className="space-y-5">
        <h2 className="font-semibold">Corrections</h2>
        <Field label="When you make a mistake">
          <div className="space-y-2">
            {CORRECTION_OPTIONS.map((option) => (
              <label key={option.value} className="flex cursor-pointer items-start gap-3">
                <input
                  type="radio"
                  name="correctionMode"
                  className="mt-1"
                  checked={form.correctionMode === option.value}
                  onChange={() => set('correctionMode', option.value)}
                />
                <span>
                  <span className="text-sm font-medium">{option.label}</span>
                  <span className="block text-xs text-slate-500">{option.description}</span>
                </span>
              </label>
            ))}
          </div>
        </Field>
      </Card>

      <Card className="space-y-5">
        <h2 className="font-semibold">Hints</h2>
        <div className="grid grid-cols-2 gap-6">
          <Field label="Hint after silence" hint="seconds">
            <input
              type="number"
              className={inputClass}
              min={1}
              max={20}
              step={0.5}
              value={form.hintSilenceMs / 1000}
              onChange={(e) => set('hintSilenceMs', Math.round(Number(e.target.value) * 1000))}
            />
          </Field>
          <Field label="Max full-sentence hints" hint="level 3, per session">
            <input
              type="number"
              className={inputClass}
              min={0}
              max={20}
              value={form.maxL3Hints}
              onChange={(e) => set('maxL3Hints', Math.round(Number(e.target.value)))}
            />
          </Field>
        </div>
      </Card>

      <Card className="space-y-5">
        <h2 className="font-semibold">Weekly plan</h2>
        <Field label="Practice days">
          <div className="flex gap-2">
            {WEEKDAYS.map((day) => (
              <button
                key={day.value}
                type="button"
                onClick={() => set('practiceDays', toggleDay(form.practiceDays, day.value))}
                className={`w-14 rounded-lg border py-2 text-sm font-medium ${
                  form.practiceDays.includes(day.value)
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                    : 'border-slate-300 text-slate-500 hover:bg-slate-50'
                }`}
              >
                {day.short}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Vlog day">
          <select
            className={`${inputClass} w-48`}
            value={form.vlogDay}
            onChange={(e) => set('vlogDay', Number(e.target.value))}
          >
            {WEEKDAYS.map((day) => (
              <option key={day.value} value={day.value}>
                {day.long}
              </option>
            ))}
          </select>
        </Field>
      </Card>

      {!parsed.success ? (
        <ErrorMessage error={new Error(parsed.error.issues.map((i) => i.message).join('; '))} />
      ) : null}
      {update.isError ? <ErrorMessage error={update.error} /> : null}

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={!dirty || !parsed.success || update.isPending}>
          {update.isPending ? 'Saving…' : 'Save settings'}
        </Button>
        {update.isSuccess && !dirty ? (
          <span className="text-sm text-emerald-600">Saved</span>
        ) : null}
      </div>
    </form>
  );
}

export function SettingsPage() {
  const { data, isLoading, error } = useSettings();
  return (
    <>
      <PageHeader title="Settings" subtitle="Level, co-host style, hints and weekly plan" />
      {isLoading ? <Spinner /> : null}
      {error ? <ErrorMessage error={error} /> : null}
      {data ? (
        <div className="max-w-2xl space-y-6">
          <SettingsForm key={JSON.stringify(data.settings)} initial={data.settings} />
          <p className="text-xs text-slate-400">
            Audio timings (from server config): turn end {data.runtime.turnEndSilenceMs} ms, VAD
            pre-roll {data.runtime.vadPrerollMs} ms, VAD tail {data.runtime.vadTailMs} ms, vlog
            pause {data.runtime.vlogPauseMs} ms.
            {data.runtime.mockProviders ? ' Mock providers are on.' : ''}
          </p>
        </div>
      ) : null}
    </>
  );
}
