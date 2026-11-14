import { vlogOutlineSchema, type VlogOutline } from '@engt/shared';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useCreateSession, useSession } from '../../api/sessions';
import { useGenerateOutline, useOutline, useSaveOutline } from '../../api/vlog';
import { Button, Card, ErrorMessage, PageHeader, Spinner } from '../../components/ui';

const inputClass =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none';

function OutlineEditor({
  initial,
  onSave,
  saving,
}: {
  initial: VlogOutline;
  onSave: (o: VlogOutline) => Promise<unknown>;
  saving: boolean;
}) {
  const [outline, setOutline] = useState<VlogOutline>(initial);
  const parsed = vlogOutlineSchema.safeParse(outline);
  const dirty = JSON.stringify(outline) !== JSON.stringify(initial);

  const setPoint = (index: number, patch: Partial<VlogOutline['points'][number]>) =>
    setOutline((o) => ({
      ...o,
      points: o.points.map((p, i) => (i === index ? { ...p, ...patch } : p)),
    }));

  return (
    <div className="space-y-4">
      <Card className="space-y-2">
        <label className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
          Opening
        </label>
        <textarea
          className={inputClass}
          rows={2}
          value={outline.opening}
          onChange={(e) => setOutline({ ...outline, opening: e.target.value })}
        />
      </Card>
      {outline.points.map((point, index) => (
        <Card key={index} className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Point {index + 1}
            </label>
            {outline.points.length > 1 ? (
              <button
                type="button"
                className="text-xs text-red-500"
                onClick={() =>
                  setOutline((o) => ({ ...o, points: o.points.filter((_, i) => i !== index) }))
                }
              >
                Remove
              </button>
            ) : null}
          </div>
          <input
            className={inputClass}
            value={point.text}
            onChange={(e) => setPoint(index, { text: e.target.value })}
          />
          {point.phrases.map((phrase, pi) => (
            <input
              key={pi}
              className={`${inputClass} text-slate-600`}
              value={phrase}
              placeholder="Useful phrase"
              onChange={(e) =>
                setPoint(index, {
                  phrases: point.phrases.map((p, j) => (j === pi ? e.target.value : p)),
                })
              }
            />
          ))}
        </Card>
      ))}
      {outline.points.length < 6 ? (
        <Button
          variant="ghost"
          onClick={() =>
            setOutline((o) => ({ ...o, points: [...o.points, { text: 'New point', phrases: [] }] }))
          }
        >
          + Add point
        </Button>
      ) : null}
      <Card className="space-y-2">
        <label className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
          Closing
        </label>
        <textarea
          className={inputClass}
          rows={2}
          value={outline.closing}
          onChange={(e) => setOutline({ ...outline, closing: e.target.value })}
        />
      </Card>
      {!parsed.success ? <ErrorMessage error={new Error('Fill in every field')} /> : null}
      <Button
        variant="secondary"
        disabled={!dirty || !parsed.success || saving}
        onClick={() => parsed.success && void onSave(parsed.data)}
      >
        {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}
      </Button>
    </div>
  );
}

/** Outline step (T-44): generate from prep answers, edit, then start recording. */
export function VlogOutlinePage() {
  const { prepSessionId = '' } = useParams();
  const navigate = useNavigate();
  const prep = useSession(prepSessionId);
  const outline = useOutline(prepSessionId);
  const generate = useGenerateOutline(prepSessionId);
  const save = useSaveOutline(prepSessionId);
  const create = useCreateSession();

  async function startRecording() {
    if (!prep.data) return;
    const session = await create.mutateAsync({
      mode: 'vlog_record',
      unitId: prep.data.unitId,
      prepSessionId,
    });
    void navigate(`/vlog/record/${session.id}`);
  }

  const current = outline.data?.outline;
  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Vlog outline"
        subtitle="Edit anything you like. The co-host follows this plan while you record."
        actions={
          current ? (
            <Button onClick={() => void startRecording()} disabled={create.isPending}>
              Start recording
            </Button>
          ) : null
        }
      />
      {outline.isLoading ? <Spinner /> : null}
      {[outline.error, generate.error, save.error, create.error].map((e, i) =>
        e ? <ErrorMessage key={i} error={e} /> : null,
      )}
      {outline.data && !current ? (
        <Card className="flex items-center justify-between">
          <span className="text-sm text-slate-600">
            Turn your prep answers into a story outline.
          </span>
          <Button onClick={() => generate.mutate()} disabled={generate.isPending}>
            {generate.isPending ? 'Writing your outline…' : 'Generate outline'}
          </Button>
        </Card>
      ) : null}
      {current ? (
        <OutlineEditor
          key={JSON.stringify(current)}
          initial={current}
          onSave={(o) => save.mutateAsync(o)}
          saving={save.isPending}
        />
      ) : null}
    </div>
  );
}
