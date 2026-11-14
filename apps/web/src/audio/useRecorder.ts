import { useCallback, useRef, useState } from 'react';

/** Short audio clip recorder (MediaRecorder) for spoken review answers (T-42). */
export function useClipRecorder() {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  const start = useCallback(async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : '';
      const instance = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      instance.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.current.push(event.data);
      };
      instance.start();
      recorder.current = instance;
      setRecording(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start recording');
    }
  }, []);

  const stop = useCallback(async (): Promise<Blob | null> => {
    const instance = recorder.current;
    if (!instance) return null;
    const done = new Promise<Blob>((resolve) => {
      instance.onstop = () =>
        resolve(new Blob(chunks.current, { type: instance.mimeType || 'audio/webm' }));
    });
    instance.stop();
    instance.stream.getTracks().forEach((t) => t.stop());
    recorder.current = null;
    setRecording(false);
    return done;
  }, []);

  return { recording, error, start, stop };
}
