import { useEffect, useRef } from 'react';
import { useSettings } from '../../api/settings';
import { useMicStream } from '../../audio/useMicStream';
import { useLiveSession } from './useLiveSession';
import { useLiveStore } from './useLiveSession';

/**
 * Wires mic → WebSocket for a live session: once the socket is ready the mic starts and the
 * session `start` message is sent. VAD events go to the server as speech_start/speech_end.
 */
export function useSessionRunner(sessionId: string | null, options: { stream?: MediaStream } = {}) {
  const settings = useSettings();
  const live = useLiveSession(sessionId);
  const ready = useLiveStore((s) => s.sessionId === sessionId && s.sessionId !== null);
  const ended = useLiveStore((s) => s.ended || s.error?.fatal === true);
  const runtime = settings.data?.runtime;

  const mic = useMicStream(
    {
      prerollMs: runtime?.vadPrerollMs ?? 300,
      tailMs: runtime?.vadTailMs ?? 1500,
      ...(options.stream ? { stream: options.stream } : {}),
    },
    {
      onAudio: live.sendAudio,
      onSpeechStart: live.speechStart,
      onSpeechEnd: live.speechEnd,
    },
  );

  const started = useRef(false);
  useEffect(() => {
    if (!ready || !runtime || started.current) return;
    started.current = true;
    void mic.start().then(() => live.start());
  }, [ready, runtime, mic, live]);

  useEffect(() => {
    if (ended) void mic.stop();
  }, [ended, mic]);

  return { live, mic, ready, ended };
}
