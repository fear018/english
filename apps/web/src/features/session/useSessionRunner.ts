import { useCallback, useEffect, useRef } from 'react';
import { useSettings } from '../../api/settings';
import { useMicStream } from '../../audio/useMicStream';
import { useLiveSession } from './useLiveSession';
import { useLiveStore } from './useLiveSession';

/**
 * Wires mic → WebSocket for a live session: once the socket is ready the mic starts and the
 * session `start` message is sent. VAD events go to the server as speech_start/speech_end.
 */
export function useSessionRunner(
  sessionId: string | null,
  options: { stream?: MediaStream; gate?: boolean; autoStart?: boolean } = {},
) {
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
      ...(options.gate === false ? { gate: false } : {}),
    },
    {
      onAudio: live.sendAudio,
      onSpeechStart: live.speechStart,
      onSpeechEnd: live.speechEnd,
    },
  );

  const started = useRef(false);
  const autoStart = options.autoStart ?? true;
  const begin = useCallback(async () => {
    if (started.current) return;
    started.current = true;
    await mic.start();
    live.start();
  }, [mic, live]);
  useEffect(() => {
    if (!ready || !runtime || !autoStart) return;
    void begin();
  }, [ready, runtime, autoStart, begin]);

  useEffect(() => {
    if (ended) void mic.stop();
  }, [ended, mic]);

  /** Starts mic + session manually when autoStart is false. */
  return { live, mic, ready: ready && Boolean(runtime), ended, begin };
}
