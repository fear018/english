import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MicPipeline, type MicCallbacks, type MicOptions } from './mic';

export type MicStatus = 'idle' | 'requesting' | 'listening' | 'error';

export interface UseMicStream {
  status: MicStatus;
  error: string | null;
  /** Input level 0..1 for a meter. */
  level: number;
  /** VAD state. */
  speaking: boolean;
  start: () => Promise<void>;
  stop: () => Promise<void>;
}

function describeError(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') return 'Microphone permission was denied.';
    if (error.name === 'NotFoundError') return 'No microphone found.';
  }
  return error instanceof Error ? error.message : 'Could not start the microphone.';
}

/** Mic capture with VAD gating (T-17). Callbacks are read from a ref, so they may change freely. */
export function useMicStream(
  options: MicOptions,
  callbacks: Pick<MicCallbacks, 'onAudio' | 'onSpeechStart' | 'onSpeechEnd'>,
): UseMicStream {
  const [status, setStatus] = useState<MicStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const pipeline = useRef<MicPipeline | null>(null);
  const callbacksRef = useRef(callbacks);
  const optionsRef = useRef(options);
  useLayoutEffect(() => {
    callbacksRef.current = callbacks;
    optionsRef.current = options;
  });

  const stop = useCallback(async () => {
    const current = pipeline.current;
    pipeline.current = null;
    await current?.stop();
    setStatus('idle');
    setSpeaking(false);
    setLevel(0);
  }, []);

  const start = useCallback(async () => {
    if (pipeline.current) return;
    setStatus('requesting');
    setError(null);
    const instance = new MicPipeline(optionsRef.current, {
      onAudio: (chunk) => callbacksRef.current.onAudio(chunk),
      onSpeechStart: () => {
        setSpeaking(true);
        callbacksRef.current.onSpeechStart();
      },
      onSpeechEnd: () => {
        setSpeaking(false);
        callbacksRef.current.onSpeechEnd();
      },
      onLevel: setLevel,
    });
    pipeline.current = instance;
    try {
      await instance.start();
      setStatus('listening');
    } catch (err) {
      pipeline.current = null;
      await instance.stop();
      setError(describeError(err));
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    return () => {
      void pipeline.current?.stop();
      pipeline.current = null;
    };
  }, []);

  return { status, error, level, speaking, start, stop };
}
