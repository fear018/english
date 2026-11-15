import type { SessionPhase } from '@engt/shared';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useEndSession, useModelStory, useSession } from '../../api/sessions';
import { useStory } from '../../api/stories';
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
  CorrectionCard,
  useElapsed,
  WordBank,
} from '../session/components';
import { TranscriptPanel } from '../session/TranscriptPanel';
import { useLiveStore } from '../session/useLiveSession';
import { CueCardPanel, MonologueSummary } from './CueCardPanel';
import { ModelStoryView } from './ModelStory';
import { useSessionRunner } from '../session/useSessionRunner';

const PHASE_LABEL: Record<SessionPhase, string> = {
  warmup: 'Part 1 · Warm-up',
  cue_card: 'Part 2 · Get ready',
  monologue: 'Part 2 · Your talk',
  discussion: 'Part 3 · Discussion',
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
  const { live, mic, ended, ready, begin } = useSessionRunner(
    isActive && sessionId ? sessionId : null,
    { autoStart: false },
  );
  const storyId = session.data?.storyId ?? null;
  const story = useModelStory(sessionId, isActive && !storyId);
  const readStory = useStory(storyId);
  // Resumed sessions (already have turns) skip the model story screen.
  const [introDone, setIntroDone] = useState(false);
  const showIntro = !introDone && (session.data?.utterances.length ?? 0) === 0;

  async function startTalking() {
    setIntroDone(true);
    await begin();
  }
  const end = useEndSession();
  const phase = useLiveStore((s) => s.phase);
  const part2 = phase === 'cue_card' || phase === 'monologue';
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
      // No hints during the Part 2 talk.
      if (useLiveStore.getState().phase === 'monologue') return;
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

  if (showIntro && storyId) {
    return (
      <div className="max-w-3xl space-y-6">
        <header>
          <div className="text-sm text-slate-500">Story retelling</div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {readStory.data?.title ?? session.data?.topic ?? '…'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Tell the story in your own words for a minute or two (the main points will be on the
            card), then we chat about it a bit. Try to use some of the new words.
          </p>
        </header>
        <Button onClick={() => void startTalking()} disabled={!ready}>
          Start
        </Button>
      </div>
    );
  }

  if (showIntro) {
    const storyData = story.data?.story;
    return (
      <div className="max-w-3xl space-y-6">
        <header className="flex items-center justify-between">
          <div>
            <div className="text-sm text-slate-500">{unit.data?.title ?? '…'}</div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Before you talk: a model story
            </h1>
            {session.data?.topic ? (
              <p className="mt-2 text-sm font-medium text-indigo-700">
                Today’s card: {session.data.topic}
              </p>
            ) : null}
            <p className="mt-1 text-sm text-slate-500">
              Today: a few warm-up questions, then a card to talk about for 1–2 minutes, then a chat
              about it. Read how someone answers today’s card, then tell your own version.
            </p>
          </div>
          <Button onClick={() => void startTalking()} disabled={!ready}>
            {storyData ? "I'm ready, let's talk" : 'Skip and start'}
          </Button>
        </header>
        <Card>
          {storyData ? (
            <ModelStoryView story={storyData} />
          ) : story.data?.status === 'failed' || story.error ? (
            <p className="text-sm text-slate-600">
              Could not prepare the model story this time. You can start the session anyway.
            </p>
          ) : (
            <div className="flex items-center gap-3 text-sm text-slate-500">
              <Spinner /> Writing a model story for today’s topic…
            </div>
          )}
        </Card>
        {storyData ? (
          <div className="flex justify-end">
            <Button onClick={() => void startTalking()} disabled={!ready}>
              I'm ready, let's talk
            </Button>
          </div>
        ) : null}
      </div>
    );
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

        <CueCardPanel onStart={live.startMonologue} onEnd={live.endMonologue} />
        <MonologueSummary />

        <Card className="space-y-6">
          <AiMessages />
          <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
            {part2 ? (
              <span className="text-sm text-slate-500">
                {phase === 'cue_card' ? 'Take a minute to think' : 'Talking — I’m just listening'}
              </span>
            ) : (
              <TurnIndicator speaking={mic.speaking} />
            )}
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
          {part2 ? null : (
            <>
              <LiveUserText />
              <WordBank />
              <AnswerMeter goal={runtimeGoal} />
            </>
          )}
        </Card>

        {part2 ? null : (
          <>
            <CorrectionCard onSkip={live.skipCorrection} />
            <HintCard
              onRequest={live.requestHint}
              disabled={turnState !== 'user_turn' || mic.speaking}
            />
          </>
        )}

        {readStory.data ? (
          <details className="rounded-xl border border-slate-200 bg-white px-4 py-3">
            <summary className="cursor-pointer text-sm font-medium text-slate-700">
              Peek at the story
            </summary>
            <div className="mt-4 space-y-3 text-sm leading-7 text-slate-700">
              {readStory.data.paragraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
          </details>
        ) : null}

        {story.data?.story ? (
          <details className="rounded-xl border border-slate-200 bg-white px-4 py-3">
            <summary className="cursor-pointer text-sm font-medium text-slate-700">
              Model story
            </summary>
            <div className="mt-4">
              <ModelStoryView story={story.data.story} />
            </div>
          </details>
        ) : null}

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
