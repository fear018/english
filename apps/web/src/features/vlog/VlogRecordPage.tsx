import { buildArc } from '@engt/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useEndSession, useSession } from '../../api/sessions';
import { completeRecording, createRecording, uploadChunk, useOutline } from '../../api/vlog';
import { Button, Card, ErrorMessage, Spinner } from '../../components/ui';
import { MicMeter, SessionError, useElapsed } from '../session/components';
import { useLiveStore } from '../session/useLiveSession';
import { useSessionRunner } from '../session/useSessionRunner';

function pickMimeType(): string {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}

/** Sequential chunk uploader so the server appends chunks in order (T-45). */
class ChunkQueue {
  private chain: Promise<void> = Promise.resolve();
  failed: Error | null = null;
  constructor(private readonly recordingId: string) {}
  push(chunk: Blob) {
    this.chain = this.chain
      .then(() => uploadChunk(this.recordingId, chunk))
      .catch((error: unknown) => {
        this.failed = error instanceof Error ? error : new Error('Upload failed');
      });
  }
  drain() {
    return this.chain;
  }
}

/** Camera + mic stream for preview and recording. */
function useCamera() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    let current: MediaStream | null = null;
    navigator.mediaDevices
      .getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      })
      .then((s) => {
        if (!active) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        current = s;
        setStream(s);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Camera unavailable'));
    return () => {
      active = false;
      current?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  return { stream, error };
}

/**
 * Vlog recording with the live co-host overlay (T-45, T-47).
 * The overlay is a separate DOM layer over the preview; MediaRecorder records the camera stream
 * itself, so the overlay is never part of the video (R-43).
 */
export function VlogRecordPage() {
  const { sessionId = '' } = useParams();
  const navigate = useNavigate();
  const session = useSession(sessionId);
  const outline = useOutline(session.data?.prepSessionId ?? undefined);
  const camera = useCamera();
  const audioStream = useMemo(
    () => (camera.stream ? new MediaStream(camera.stream.getAudioTracks()) : undefined),
    [camera.stream],
  );
  const isActive = session.data?.status === 'active';
  const runner = useSessionRunner(isActive && audioStream ? sessionId : null, {
    ...(audioStream ? { stream: audioStream } : {}),
    gate: false,
    autoStart: false,
  });
  const end = useEndSession();
  const progress = useLiveStore((s) => s.outline);
  const videoRef = useRef<HTMLVideoElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const queueRef = useRef<ChunkQueue | null>(null);
  const recordingIdRef = useRef<string | null>(null);
  const startedAtRef = useRef(0);
  const [recording, setRecording] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const elapsed = useElapsed(recording);

  const arc = useMemo(
    () => (outline.data?.outline ? buildArc(outline.data.outline) : []),
    [outline.data],
  );

  useEffect(() => {
    if (videoRef.current && camera.stream) videoRef.current.srcObject = camera.stream;
  }, [camera.stream]);

  async function start() {
    if (!camera.stream) return;
    setError(null);
    try {
      const mime = pickMimeType();
      const rec = await createRecording(sessionId, mime || 'video/webm');
      recordingIdRef.current = rec.id;
      const queue = new ChunkQueue(rec.id);
      queueRef.current = queue;
      const recorder = new MediaRecorder(camera.stream, mime ? { mimeType: mime } : undefined);
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) queue.push(event.data);
      };
      recorderRef.current = recorder;
      // Start STT (ungated) together with the video so subtitles line up.
      await runner.begin();
      recorder.start(2000);
      startedAtRef.current = performance.now();
      setRecording(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start recording');
    }
  }

  async function stop() {
    const recorder = recorderRef.current;
    if (!recorder) return;
    setSaving(true);
    const stopped = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });
    recorder.stop();
    await stopped;
    setRecording(false);
    const durationMs = Math.round(performance.now() - startedAtRef.current);
    try {
      await queueRef.current?.drain();
      if (queueRef.current?.failed) throw queueRef.current.failed;
      if (recordingIdRef.current) await completeRecording(recordingIdRef.current, durationMs);
      await runner.mic.stop();
      await end.mutateAsync(sessionId);
      void navigate(`/vlog/${sessionId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the recording');
      setSaving(false);
    }
  }

  if (session.isLoading) return <Spinner />;
  if (session.error) return <ErrorMessage error={session.error} />;
  if (session.data && !isActive) {
    void navigate(`/vlog/${sessionId}`, { replace: true });
    return null;
  }

  return (
    <div className="grid grid-cols-[1fr_280px] gap-6">
      <div className="space-y-4">
        <div className="relative overflow-hidden rounded-2xl bg-black">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="aspect-video w-full -scale-x-100 object-cover"
          />
          {/* R-40: one large line, max 8 words. Separate DOM layer, not recorded (R-43). */}
          {progress.overlay ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-8 flex justify-center px-6">
              <div className="max-w-[90%] truncate rounded-xl bg-black/65 px-6 py-3 text-3xl font-semibold text-white">
                {progress.overlay}
              </div>
            </div>
          ) : null}
          {recording ? (
            <div className="absolute top-4 left-4 flex items-center gap-2 rounded-full bg-red-600 px-3 py-1 text-sm font-semibold text-white">
              <span className="h-2 w-2 animate-pulse rounded-full bg-white" /> REC {elapsed}
            </div>
          ) : null}
        </div>
        <div className="flex items-center justify-between">
          <MicMeter level={runner.mic.level} active={runner.mic.status === 'listening'} />
          {recording ? (
            <Button variant="danger" onClick={() => void stop()} disabled={saving}>
              {saving ? 'Saving…' : 'Stop and save'}
            </Button>
          ) : (
            <Button
              onClick={() => void start()}
              disabled={!camera.stream || !runner.ready || saving}
            >
              Start recording
            </Button>
          )}
        </div>
        <SessionError />
        {[camera.error, runner.mic.error, error].map((e, i) =>
          e ? <ErrorMessage key={i} error={new Error(e)} /> : null,
        )}
      </div>

      <aside>
        <Card>
          <h2 className="mb-3 font-semibold">Story arc</h2>
          {arc.length === 0 ? (
            <p className="text-sm text-slate-500">No outline. Just talk freely.</p>
          ) : (
            <ol className="space-y-2">
              {arc.map((item, index) => {
                const current = index === progress.currentIndex;
                const done = progress.completed.includes(index);
                return (
                  <li
                    key={index}
                    className={`rounded-lg px-3 py-2 text-sm ${
                      current
                        ? 'bg-indigo-600 text-white'
                        : done
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-50 text-slate-600'
                    }`}
                  >
                    <div className="text-[10px] font-semibold tracking-wide uppercase opacity-70">
                      {done && !current ? '✓ ' : ''}
                      {item.kind}
                    </div>
                    {item.cue}
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
      </aside>
    </div>
  );
}
