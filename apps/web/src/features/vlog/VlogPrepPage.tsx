import { useNavigate, useParams } from 'react-router';
import { useEndSession, useSession } from '../../api/sessions';
import { Button, Card, ErrorMessage, PageHeader, Spinner } from '../../components/ui';
import {
  AiMessages,
  LiveUserText,
  MicMeter,
  SessionError,
  TurnIndicator,
} from '../session/components';
import { TranscriptPanel } from '../session/TranscriptPanel';
import { useSessionRunner } from '../session/useSessionRunner';

/** Vlog prep dialog (T-43): the AI asks a few questions, you answer by voice. No hints. */
export function VlogPrepPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const session = useSession(sessionId);
  const isActive = session.data?.status === 'active';
  const { mic } = useSessionRunner(isActive && sessionId ? sessionId : null);
  const end = useEndSession();

  async function finish() {
    if (!sessionId) return;
    await mic.stop();
    await end.mutateAsync(sessionId);
    void navigate(`/vlog/outline/${sessionId}`);
  }

  if (session.isLoading) return <Spinner />;
  if (session.error) return <ErrorMessage error={session.error} />;
  if (session.data && !isActive) {
    void navigate(`/vlog/outline/${session.data.id}`, { replace: true });
    return null;
  }

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Vlog prep"
        subtitle="Answer a few questions. Your answers become the outline."
        actions={
          <div className="flex items-center gap-4">
            <MicMeter level={mic.level} active={mic.status === 'listening'} />
            <Button onClick={() => void finish()} disabled={end.isPending}>
              Done, make my outline
            </Button>
          </div>
        }
      />
      <SessionError />
      {mic.error ? <ErrorMessage error={new Error(mic.error)} /> : null}
      <Card className="space-y-6">
        <AiMessages />
        <div className="border-t border-slate-100 pt-4">
          <TurnIndicator speaking={mic.speaking} />
        </div>
        <LiveUserText />
      </Card>
      <TranscriptPanel defaultOpen />
    </div>
  );
}
