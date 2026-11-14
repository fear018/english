import WebSocket from 'ws';
import { z } from 'zod';
import type { SttEvents, SttProvider, SttStream, SttStreamOptions } from './types.js';

const DEEPGRAM_URL = 'wss://api.deepgram.com/v1/listen';

/** Deepgram requires data at least every ~10 s; we keep the stream alive well before that (R-08). */
export const KEEPALIVE_AFTER_MS = 4000;

const wordSchema = z.object({
  word: z.string(),
  punctuated_word: z.string().optional(),
  start: z.number(),
  end: z.number(),
  confidence: z.number().optional(),
});

const resultsSchema = z.object({
  type: z.literal('Results'),
  is_final: z.boolean().optional(),
  start: z.number(),
  duration: z.number(),
  channel: z.object({
    alternatives: z.array(
      z.object({ transcript: z.string(), words: z.array(wordSchema).optional() }),
    ),
  }),
});

const messageSchema = z.union([
  resultsSchema,
  z.object({ type: z.literal('UtteranceEnd') }).loose(),
  z.object({ type: z.string() }).loose(),
]);

export interface DeepgramOptions {
  apiKey: string;
  model: string;
  language?: string;
  /** For tests: socket factory. */
  connect?: (url: string, apiKey: string) => WebSocket;
}

export function buildDeepgramUrl(options: DeepgramOptions, stream: SttStreamOptions): string {
  const params = new URLSearchParams({
    model: options.model,
    language: options.language ?? 'en',
    encoding: 'linear16',
    sample_rate: String(stream.sampleRate),
    channels: '1',
    interim_results: 'true',
    punctuate: 'true',
    // smart_format would turn spoken numbers into digits ("seven o'clock" → "07:00").
    smart_format: 'false',
    endpointing: '300',
    // Deepgram minimum is 1000 ms.
    utterance_end_ms: String(Math.max(1000, stream.utteranceEndMs)),
    vad_events: 'true',
  });
  return `${DEEPGRAM_URL}?${params.toString()}`;
}

function defaultConnect(url: string, apiKey: string): WebSocket {
  return new WebSocket(url, { headers: { Authorization: `Token ${apiKey}` } });
}

/** Parses one Deepgram message and calls the matching event. Exported for tests. */
export function handleDeepgramMessage(raw: string, offsetMs: number, events: SttEvents): void {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return;
  }
  const parsed = messageSchema.safeParse(json);
  if (!parsed.success) return;
  const message = parsed.data;
  if (message.type === 'UtteranceEnd') {
    events.onUtteranceEnd();
    return;
  }
  const results = resultsSchema.safeParse(message);
  if (!results.success) return;
  const alternative = results.data.channel.alternatives[0];
  const text = alternative?.transcript.trim() ?? '';
  if (!text) return;
  if (results.data.is_final) {
    events.onFinal({
      text,
      startMs: Math.round(results.data.start * 1000) + offsetMs,
      endMs: Math.round((results.data.start + results.data.duration) * 1000) + offsetMs,
      words: (alternative?.words ?? []).map((w) => ({
        word: w.punctuated_word ?? w.word,
        start: Math.round(w.start * 1000) + offsetMs,
        end: Math.round(w.end * 1000) + offsetMs,
        ...(w.confidence !== undefined ? { confidence: w.confidence } : {}),
      })),
    });
  } else {
    events.onInterim(text);
  }
}

class DeepgramStream implements SttStream {
  private socket: WebSocket | undefined;
  private closedByUs = false;
  private reconnected = false;
  private lastAudioAt = Date.now();
  private keepaliveTimer: NodeJS.Timeout | undefined;
  private pending: Buffer[] = [];
  /** Audio ms sent on earlier sockets, so timestamps stay monotonic after a reconnect. */
  private offsetMs = 0;
  private sentBytes = 0;

  constructor(
    private readonly options: DeepgramOptions,
    private readonly streamOptions: SttStreamOptions,
    private readonly events: SttEvents,
  ) {}

  async connect(): Promise<void> {
    const url = buildDeepgramUrl(this.options, this.streamOptions);
    const socket = (this.options.connect ?? defaultConnect)(url, this.options.apiKey);
    this.socket = socket;
    await new Promise<void>((resolve, reject) => {
      socket.once('open', () => resolve());
      socket.once('error', (error) => reject(error));
    });
    socket.on('message', (data, isBinary) => {
      if (isBinary) return;
      const text = Array.isArray(data)
        ? Buffer.concat(data).toString('utf8')
        : Buffer.from(data as ArrayBuffer).toString('utf8');
      handleDeepgramMessage(text, this.offsetMs, this.events);
    });
    socket.on('error', (error) => this.events.onError(error));
    socket.on('close', () => void this.handleClose());
    for (const chunk of this.pending.splice(0)) this.send(chunk);
    this.startKeepalive();
  }

  private bytesToMs(bytes: number): number {
    return Math.round((bytes / 2 / this.streamOptions.sampleRate) * 1000);
  }

  private startKeepalive(): void {
    clearInterval(this.keepaliveTimer);
    this.keepaliveTimer = setInterval(() => {
      if (
        Date.now() - this.lastAudioAt >= KEEPALIVE_AFTER_MS &&
        this.socket?.readyState === WebSocket.OPEN
      ) {
        this.socket.send(JSON.stringify({ type: 'KeepAlive' }));
      }
    }, 1000);
  }

  private async handleClose(): Promise<void> {
    clearInterval(this.keepaliveTimer);
    if (this.closedByUs) {
      this.events.onClose();
      return;
    }
    if (this.reconnected) {
      this.events.onError(new Error('Deepgram connection lost'));
      this.events.onClose();
      return;
    }
    this.reconnected = true;
    this.offsetMs += this.bytesToMs(this.sentBytes);
    this.sentBytes = 0;
    try {
      await this.connect();
    } catch (error) {
      this.events.onError(error instanceof Error ? error : new Error('Deepgram reconnect failed'));
      this.events.onClose();
    }
  }

  private send(chunk: Buffer): void {
    this.socket?.send(chunk);
    this.sentBytes += chunk.length;
  }

  push(chunk: Buffer): void {
    this.lastAudioAt = Date.now();
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.send(chunk);
    } else if (!this.closedByUs) {
      this.pending.push(chunk);
      // Keep at most ~5 s while reconnecting.
      while (this.pending.length > 50) this.pending.shift();
    }
  }

  async close(): Promise<void> {
    this.closedByUs = true;
    clearInterval(this.keepaliveTimer);
    const socket = this.socket;
    if (!socket || socket.readyState === WebSocket.CLOSED) {
      this.events.onClose();
      return;
    }
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'CloseStream' }));
    }
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        socket.terminate();
        resolve();
      }, 3000);
      socket.once('close', () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }
}

const prerecordedSchema = z.object({
  results: z.object({
    channels: z.array(z.object({ alternatives: z.array(z.object({ transcript: z.string() })) })),
  }),
});

export class DeepgramSttProvider implements SttProvider {
  constructor(private readonly options: DeepgramOptions) {}

  async transcribe(audio: Buffer, mimeType: string): Promise<string> {
    const params = new URLSearchParams({
      model: this.options.model,
      language: this.options.language ?? 'en',
      punctuate: 'true',
    });
    const response = await fetch(`https://api.deepgram.com/v1/listen?${params.toString()}`, {
      method: 'POST',
      headers: { Authorization: `Token ${this.options.apiKey}`, 'Content-Type': mimeType },
      body: new Uint8Array(audio),
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(`Deepgram transcription failed (${response.status})`);
    const parsed = prerecordedSchema.parse(await response.json());
    return parsed.results.channels[0]?.alternatives[0]?.transcript.trim() ?? '';
  }

  async open(options: SttStreamOptions, events: SttEvents): Promise<SttStream> {
    const stream = new DeepgramStream(this.options, options, events);
    await stream.connect();
    return stream;
  }
}
