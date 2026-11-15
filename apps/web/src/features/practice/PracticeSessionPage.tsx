import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useEndSession, useSession } from '../../api/sessions';
import { useSettings } from '../../api/settings';
import { useUnit } from '../../api/units';
import { Button, Card, ErrorMessage, Spinner } from '../../components/ui';
import {
  AiMessages,
  HintCard,
  LiveUserText,
  MicMeter,
  SessionError,
  TargetsChecklist,
  TurnIndicator,
  AnswerMeter,
  useElapsed,
  WordBank,
} from '../session/components';
import { TranscriptPanel } from '../session/TranscriptPanel';
import { useLiveStore } from '../session/useLiveSession';
import { useSessionRunner } from '../session/useSessionRunner';

const PHASE_LABEL = {
  warmup: 'Warm-up',
  free: 'Free talk',
  prep: 'Vlog prep',
  record: 'Recording',
};

/** Live practice screen (T-28). */
export function PracticeSessionPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const session = useSession(sessionId);
  const unit = useUnit(session.data?.unitId);
  const isActive = session.data?.status === 'active';
  const { live, mic, ended } = useSessionRunner(isActive && sessionId ? sessionId : null);
  const end = useEndSession();
  const phase = useLiveStore((s) => s.phase);
  const turnState = useLiveStore((s) => s.turnState);
  const elapsed = useElapsed(mic.status === 'listening' && !ended);
  const settings = useSettings();
  const runtimeGoal = settings.data?.runtime.answerGoalWords ?? 15;

  // Space requests a hint (R-10), unless typing in a field.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName)) return;
      event.preventDefault();
      live.requestHint();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [live]);

  async function finish() {
    if (!sessionId) return;
    await mic.stop();
    await end.mutateAsync(sessionId);
    void navigate(`/sessions/${sessionId}`);
  }

  if (session.isLoading) return <Spinner />;
  if (session.error) return <ErrorMessage error={session.error} />;
  if (session.data && !isActive) {
    void navigate(`/sessions/${session.data.id}`, { replace: true });
    return null;
  }

  return (
    <div className="grid grid-cols-[1fr_300px] gap-8">
      <div className="space-y-6">
        <header className="flex items-center justify-between">
          <div>
            <div className="text-sm text-slate-500">{unit.data?.title ?? '…'}</div>
            <div className="mt-1 flex items-center gap-3">
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                {PHASE_LABEL[phase]}
              </span>
              <span className="font-mono text-sm text-slate-500 tabular-nums">{elapsed}</span>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <MicMeter level={mic.level} active={mic.status === 'listening'} />
            <Button variant="danger" onClick={() => void finish()} disabled={end.isPending}>
              {end.isPending ? 'Ending…' : 'End session'}
            </Button>
          </div>
        </header>

        <SessionError />
        {mic.error ? <ErrorMessage error={new Error(mic.error)} /> : null}

        <Card className="space-y-6">
          <AiMessages />
          <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
            <TurnIndicator speaking={mic.speaking} />
            <span className="text-xs text-slate-400">
              {mic.status === 'requesting'
                ? 'Allow microphone access…'
                : mic.status === 'listening'
                  ? 'Mic on'
                  : live.connection === 'open'
                    ? 'Starting…'
                    : live.connection}
            </span>
          </div>
          <LiveUserText />
          <WordBank />
          <AnswerMeter goal={runtimeGoal} />
        </Card>

        <HintCard
          onRequest={live.requestHint}
          disabled={turnState !== 'user_turn' || mic.speaking}
        />

        <TranscriptPanel />
      </div>

      <aside className="space-y-4">
        <Card>
          <h2 className="mb-4 font-semibold">Targets</h2>
          {unit.data ? <TargetsChecklist unit={unit.data} /> : <Spinner />}
        </Card>
      </aside>
    </div>
  );
}
