import type {
  SttEvents,
  SttFinalSegment,
  SttProvider,
  SttStream,
  SttStreamOptions,
} from './types.js';

export type MockSttEvent =
  | { at: number; type: 'interim'; text: string }
  | { at: number; type: 'final'; text: string; startMs?: number; endMs?: number }
  | { at: number; type: 'utterance_end' }
  | { at: number; type: 'error'; message: string };

export interface MockSttOptions {
  /** Text returned by transcribe() (review answers). */
  transcription?: string;
  /**
   * `timed`: replay `events` at fixed times after open (tests).
   * `audio`: every new burst of audio consumes the next utterance from `utterances` (dev mode).
   */
  mode: 'timed' | 'audio';
  events?: MockSttEvent[];
  utterances?: string[];
}

export const DEFAULT_MOCK_UTTERANCES = [
  'I usually get up at seven and I have breakfast at home.',
  'Yesterday I was walking to work when it started to rain.',
  "I've just finished a big report, and I haven't checked my emails yet.",
  "This weekend I'm going to visit my parents, and I think it will be sunny.",
  'Sometimes I stay up late because I watch series.',
];

function segment(text: string, startMs: number, endMs: number): SttFinalSegment {
  const words = text.split(/\s+/).filter(Boolean);
  const step = words.length > 0 ? (endMs - startMs) / words.length : 0;
  return {
    text,
    startMs,
    endMs,
    words: words.map((word, i) => ({
      word,
      start: Math.round(startMs + i * step),
      end: Math.round(startMs + (i + 1) * step),
      confidence: 0.99,
    })),
  };
}

class MockSttStream implements SttStream {
  private timers = new Set<NodeJS.Timeout>();
  private closed = false;
  private utteranceIndex = 0;
  private inBurst = false;
  private endTimer: NodeJS.Timeout | undefined;
  private audioMs = 0;
  private burstStartMs = 0;
  readonly received: Buffer[] = [];

  constructor(
    private readonly options: MockSttOptions,
    private readonly streamOptions: SttStreamOptions,
    private readonly events: SttEvents,
  ) {
    if (options.mode === 'timed') {
      for (const event of options.events ?? []) this.schedule(event.at, () => this.emit(event));
    }
  }

  private schedule(delay: number, fn: () => void): void {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      if (!this.closed) fn();
    }, delay);
    this.timers.add(timer);
  }

  private emit(event: MockSttEvent): void {
    switch (event.type) {
      case 'interim':
        this.events.onInterim(event.text);
        break;
      case 'final':
        this.events.onFinal(segment(event.text, event.startMs ?? 0, event.endMs ?? 1000));
        break;
      case 'utterance_end':
        this.events.onUtteranceEnd();
        break;
      case 'error':
        this.events.onError(new Error(event.message));
        break;
    }
  }

  push(chunk: Buffer): void {
    if (this.closed) return;
    this.received.push(chunk);
    const chunkMs = (chunk.length / 2 / this.streamOptions.sampleRate) * 1000;
    if (this.options.mode === 'audio') {
      if (!this.inBurst) {
        this.inBurst = true;
        this.burstStartMs = this.audioMs;
        const utterances = this.options.utterances ?? DEFAULT_MOCK_UTTERANCES;
        const text = utterances[this.utteranceIndex % utterances.length] ?? 'Hello.';
        this.utteranceIndex += 1;
        const words = text.split(' ');
        const half = words.slice(0, Math.ceil(words.length / 2)).join(' ');
        const start = this.burstStartMs;
        this.schedule(300, () => this.events.onInterim(half));
        this.schedule(700, () => this.events.onFinal(segment(text, start, start + 2000)));
      }
      clearTimeout(this.endTimer);
      this.endTimer = setTimeout(() => {
        this.inBurst = false;
        if (!this.closed) this.events.onUtteranceEnd();
      }, this.streamOptions.utteranceEndMs);
    }
    this.audioMs += chunkMs;
  }

  close(): Promise<void> {
    if (!this.closed) {
      this.closed = true;
      for (const timer of this.timers) clearTimeout(timer);
      clearTimeout(this.endTimer);
      this.events.onClose();
    }
    return Promise.resolve();
  }
}

export class MockSttProvider implements SttProvider {
  readonly streams: MockSttStream[] = [];

  constructor(private readonly options: MockSttOptions = { mode: 'audio' }) {}

  transcribe(): Promise<string> {
    return Promise.resolve(this.options.transcription ?? DEFAULT_MOCK_UTTERANCES[0] ?? '');
  }

  open(options: SttStreamOptions, events: SttEvents): Promise<SttStream> {
    const stream = new MockSttStream(this.options, options, events);
    this.streams.push(stream);
    return Promise.resolve(stream);
  }
}
