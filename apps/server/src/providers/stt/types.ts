import type { WordTiming } from '../../db/schema/index.js';

export interface SttFinalSegment {
  text: string;
  /** Milliseconds on the STT audio timeline (only gated speech is sent, see R-05). */
  startMs: number;
  endMs: number;
  words: WordTiming[];
}

export interface SttEvents {
  onInterim(text: string): void;
  onFinal(segment: SttFinalSegment): void;
  /** The provider detected the end of an utterance (R-01). */
  onUtteranceEnd(): void;
  onError(error: Error): void;
  /** Stream closed for good (after close() or a failed reconnect). */
  onClose(): void;
}

export interface SttStreamOptions {
  sampleRate: number;
  /** Silence that ends an utterance (turn_end_silence_ms). */
  utteranceEndMs: number;
}

export interface SttStream {
  /** PCM16 LE mono audio. */
  push(chunk: Buffer): void;
  close(): Promise<void>;
}

export interface SttProvider {
  open(options: SttStreamOptions, events: SttEvents): Promise<SttStream>;
  /** Transcribes a short prerecorded clip (review answers). */
  transcribe(audio: Buffer, mimeType: string): Promise<string>;
}
