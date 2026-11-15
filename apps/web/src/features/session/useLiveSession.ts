import { serverMessageSchema, type ClientMessage } from '@engt/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { applyServerMessage, initialLiveState, type LiveState } from './liveState';

interface LiveStore extends LiveState {
  apply: (raw: unknown) => void;
  reset: () => void;
}

/** Live session state (Zustand), shared by all session screens. */
export const useLiveStore = create<LiveStore>((set) => ({
  ...initialLiveState,
  apply: (raw) => {
    const parsed = serverMessageSchema.safeParse(raw);
    if (parsed.success) set((state) => applyServerMessage(state, parsed.data));
  },
  reset: () => set({ ...initialLiveState }),
}));

export type ConnectionStatus = 'connecting' | 'open' | 'closed' | 'error';

export interface LiveSessionControls {
  connection: ConnectionStatus;
  start: () => void;
  stop: () => void;
  requestHint: () => void;
  skipCorrection: () => void;
  startMonologue: () => void;
  endMonologue: () => void;
  sendAudio: (chunk: ArrayBuffer) => void;
  speechStart: () => void;
  speechEnd: () => void;
}

function wsUrl(sessionId: string): string {
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${protocol}://${window.location.host}/ws/sessions/${sessionId}`;
}

/** Connects to /ws/sessions/:id and feeds the live store (T-21). */
export function useLiveSession(sessionId: string | null): LiveSessionControls {
  const socketRef = useRef<WebSocket | null>(null);
  const startedAt = useRef(0);
  // Status is keyed by session id, so a new session starts as 'connecting' without a reset.
  const [status, setStatus] = useState<{ sessionId: string | null; value: ConnectionStatus }>({
    sessionId: null,
    value: 'connecting',
  });
  const connection: ConnectionStatus = status.sessionId === sessionId ? status.value : 'connecting';
  const apply = useLiveStore((s) => s.apply);
  const reset = useLiveStore((s) => s.reset);

  useEffect(() => {
    if (!sessionId) return;
    reset();
    startedAt.current = performance.now();
    const setConnection = (value: ConnectionStatus) => setStatus({ sessionId, value });
    const socket = new WebSocket(wsUrl(sessionId));
    socket.binaryType = 'arraybuffer';
    socketRef.current = socket;
    socket.onopen = () => setConnection('open');
    let errored = false;
    socket.onclose = () => {
      if (!errored) setConnection('closed');
    };
    socket.onerror = () => {
      errored = true;
      setConnection('error');
    };
    socket.onmessage = (event: MessageEvent<string | ArrayBuffer>) => {
      if (typeof event.data !== 'string') return;
      try {
        apply(JSON.parse(event.data));
      } catch {
        // ignore malformed frames
      }
    };
    return () => {
      socket.onclose = null;
      socket.close();
      socketRef.current = null;
    };
  }, [sessionId, apply, reset]);

  const sendJson = useCallback((message: ClientMessage) => {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  }, []);

  const at = () => Math.max(0, Math.round(performance.now() - startedAt.current));

  return {
    connection,
    start: useCallback(() => sendJson({ type: 'start' }), [sendJson]),
    stop: useCallback(() => sendJson({ type: 'stop' }), [sendJson]),
    requestHint: useCallback(() => sendJson({ type: 'hint_request' }), [sendJson]),
    skipCorrection: useCallback(() => sendJson({ type: 'skip_correction' }), [sendJson]),
    startMonologue: useCallback(() => sendJson({ type: 'start_monologue' }), [sendJson]),
    endMonologue: useCallback(() => sendJson({ type: 'end_monologue' }), [sendJson]),
    sendAudio: useCallback((chunk: ArrayBuffer) => {
      const socket = socketRef.current;
      if (socket?.readyState === WebSocket.OPEN) socket.send(chunk);
    }, []),
    speechStart: useCallback(() => sendJson({ type: 'speech_start', at: at() }), [sendJson]),
    speechEnd: useCallback(() => sendJson({ type: 'speech_end', at: at() }), [sendJson]),
  };
}
