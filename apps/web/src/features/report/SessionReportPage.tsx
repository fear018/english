import { useParams } from 'react-router';
import { useSession } from '../../api/sessions';
import { Card, ErrorMessage, PageHeader, Spinner } from '../../components/ui';

export function SessionReportPage() {
  const { sessionId } = useParams();
  const session = useSession(sessionId);
  return (
    <>
      <PageHeader title="Session report" />
      {session.isLoading ? <Spinner /> : null}
      {session.error ? <ErrorMessage error={session.error} /> : null}
      {session.data ? (
        <Card className="space-y-2">
          {session.data.utterances.map((u) => (
            <p key={u.id} className={u.speaker === 'ai' ? 'text-indigo-700' : 'text-slate-800'}>
              <b>{u.speaker === 'ai' ? 'AI' : 'You'}:</b> {u.text}
            </p>
          ))}
        </Card>
      ) : null}
    </>
  );
}
