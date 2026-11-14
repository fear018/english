import { AUDIO_CHUNK_MS } from '@engt/shared';
import { MicVAD } from '@ricky0123/vad-web';
import workletUrl from './pcm-worklet.ts?worker&url';
import { AudioGate } from './gate';

export interface MicCallbacks {
  /** Gated PCM16 16 kHz chunk to send to STT. */
  onAudio: (chunk: ArrayBuffer) => void;
  onSpeechStart: () => void;
  onSpeechEnd: () => void;
  onLevel: (level: number) => void;
}

export interface MicOptions {
  prerollMs: number;
  tailMs: number;
  /** Use an existing stream (vlog recording shares the camera stream's audio track). */
  stream?: MediaStream;
  /**
   * VAD gating (R-05..R-07). Disabled for vlog recording, so the STT timeline matches the video
   * for subtitles; VAD events are still emitted for pause detection (R-41).
   */
  gate?: boolean;
}

/**
 * Mic pipeline: getUserMedia → AudioWorklet (16 kHz PCM16, 100 ms chunks) → VAD gate.
 * Silero VAD (vad-web) drives the gate and the speech_start/speech_end events (R-05..R-07, R-09).
 */
export class MicPipeline {
  private context: AudioContext | undefined;
  private stream: MediaStream | undefined;
  private ownsStream = false;
  private node: AudioWorkletNode | undefined;
  private vad: MicVAD | undefined;
  private gate: AudioGate<ArrayBuffer>;

  constructor(
    private readonly options: MicOptions,
    private readonly callbacks: MicCallbacks,
  ) {
    this.gate = new AudioGate({
      chunkMs: AUDIO_CHUNK_MS,
      prerollMs: options.prerollMs,
      tailMs: options.tailMs,
    });
  }

  async start(): Promise<void> {
    if (this.options.stream) {
      this.stream = this.options.stream;
    } else {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      this.ownsStream = true;
    }
    const context = new AudioContext();
    this.context = context;
    await context.audioWorklet.addModule(workletUrl);
    const source = context.createMediaStreamSource(this.stream);
    const node = new AudioWorkletNode(context, 'pcm-capture', {
      numberOfInputs: 1,
      numberOfOutputs: 0,
      channelCount: 1,
    });
    this.node = node;
    node.port.onmessage = (
      event: MessageEvent<{ type: string; pcm?: ArrayBuffer; value?: number }>,
    ) => {
      if (event.data.type === 'chunk' && event.data.pcm) {
        if (this.options.gate === false) {
          this.callbacks.onAudio(event.data.pcm);
          return;
        }
        for (const chunk of this.gate.push(event.data.pcm)) this.callbacks.onAudio(chunk);
      } else if (event.data.type === 'level' && event.data.value !== undefined) {
        this.callbacks.onLevel(Math.min(1, event.data.value * 4));
      }
    };
    source.connect(node);

    const stream = this.stream;
    this.vad = await MicVAD.new({
      audioContext: context,
      getStream: () => Promise.resolve(stream),
      pauseStream: () => Promise.resolve(),
      resumeStream: () => Promise.resolve(stream),
      model: 'v5',
      baseAssetPath: '/vad/',
      onnxWASMBasePath: '/vad/',
      positiveSpeechThreshold: 0.5,
      negativeSpeechThreshold: 0.35,
      redemptionMs: 400,
      preSpeechPadMs: 0,
      minSpeechMs: 250,
      startOnLoad: true,
      onSpeechStart: () => {
        const preroll = this.gate.speechStart();
        if (this.options.gate !== false) for (const chunk of preroll) this.callbacks.onAudio(chunk);
        this.callbacks.onSpeechStart();
      },
      onSpeechEnd: () => {
        this.gate.speechEnd();
        this.callbacks.onSpeechEnd();
      },
      onVADMisfire: () => {
        this.gate.speechEnd();
        this.callbacks.onSpeechEnd();
      },
    });
  }

  async stop(): Promise<void> {
    await this.vad?.destroy().catch(() => undefined);
    this.vad = undefined;
    this.node?.disconnect();
    this.node = undefined;
    if (this.ownsStream) this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    await this.context?.close().catch(() => undefined);
    this.context = undefined;
    this.gate.reset();
  }
}
