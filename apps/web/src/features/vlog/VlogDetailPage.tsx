import { Link, useParams } from 'react-router';
import { useSessionReport } from '../../api/review';
import { useVlog } from '../../api/vlog';
import { Button, Card, ErrorMessage, PageHeader, Spinner } from '../../components/ui';

/** One vlog: video, transcript, report and downloads (T-49). */
export function VlogDetailPage() {
  const { sessionId } = useParams();
  const vlog = useVlog(sessionId);
  const report = useSessionReport(sessionId);
  const data = vlog.data;
  const analysis = report.data?.analysis;

  return (
    <>
      <PageHeader
        title="Vlog"
        subtitle={
          data ? `${data.unitTitle} · ${new Date(data.startedAt).toLocaleString()}` : undefined
        }
        actions={
          <Link to="/vlog">
            <Button variant="secondary">All vlogs</Button>
          </Link>
        }
      />
      {vlog.isLoading ? <Spinner /> : null}
      {vlog.error ? <ErrorMessage error={vlog.error} /> : null}
      {data ? (
        <div className="grid grid-cols-[1fr_300px] gap-6">
          <div className="space-y-6">
            {data.recording ? (
              <video
                src={data.recording.url}
                controls
                className="aspect-video w-full rounded-2xl bg-black"
              />
            ) : (
              <Card>No video was saved for this vlog.</Card>
            )}
            <Card>
              <h2 className="mb-3 font-semibold">Cleaned transcript</h2>
              {!analysis || analysis.status === 'pending' ? (
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <Spinner /> Analysing…
                </div>
              ) : analysis.cleanedTranscript ? (
                <div className="space-y-3 whitespace-pre-line text-slate-800">
                  {analysis.cleanedTranscript}
                </div>
              ) : (
                <p className="text-sm text-slate-500">Not available.</p>
              )}
            </Card>
            {analysis && analysis.status === 'done' ? (
              <Card>
                <h2 className="mb-3 font-semibold">Corrections ({analysis.errors.length})</h2>
                <ul className="divide-y divide-slate-100 text-sm">
                  {analysis.errors.map((e, i) => (
                    <li key={i} className="py-2">
                      <span className="text-red-600 line-through">{e.original}</span>{' '}
                      <span className="text-emerald-700">→ {e.corrected}</span>
                      <div className="text-slate-500">{e.explanation}</div>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}
          </div>
          <aside className="space-y-4">
            <Card className="space-y-2">
              <h2 className="font-semibold">Downloads</h2>
              {data.recording ? (
                <a
                  className="block text-sm text-indigo-600 hover:underline"
                  href={`${data.recording.url}?download=1`}
                >
                  Video
                </a>
              ) : null}
              <a
                className="block text-sm text-indigo-600 hover:underline"
                href={`/api/sessions/${data.sessionId}/export.md`}
              >
                Transcript (Markdown)
              </a>
              <a
                className="block text-sm text-indigo-600 hover:underline"
                href={`/api/sessions/${data.sessionId}/export.srt`}
              >
                Subtitles (SRT)
              </a>
            </Card>
            <Card className="space-y-2">
              <h2 className="font-semibold">Report</h2>
              <Link
                className="text-sm text-indigo-600 hover:underline"
                to={`/sessions/${data.sessionId}`}
              >
                Full report with metrics →
              </Link>
            </Card>
            {data.outline ? (
              <Card>
                <h2 className="mb-2 font-semibold">Outline</h2>
                <ol className="list-decimal space-y-1 pl-4 text-sm text-slate-600">
                  {data.outline.points.map((p, i) => (
                    <li key={i}>{p.text}</li>
                  ))}
                </ol>
              </Card>
            ) : null}
          </aside>
        </div>
      ) : null}
    </>
  );
}
