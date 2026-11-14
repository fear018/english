/// <reference lib="webworker" />
// AudioWorklet: converts the mic input to 16 kHz mono PCM16 chunks of 100 ms (T-17).
import { Downsampler, rms } from './downsample';

declare const sampleRate: number;
declare function registerProcessor(
  name: string,
  processorCtor: new (options?: unknown) => {
    readonly port: MessagePort;
    process(inputs: Float32Array[][]): boolean;
  },
): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

const TARGET_RATE = 16000;
const CHUNK_SAMPLES = 1600;

class PcmCaptureProcessor extends AudioWorkletProcessor {
  private readonly downsampler = new Downsampler(sampleRate, TARGET_RATE, CHUNK_SAMPLES);
  private levelAcc = 0;
  private levelBlocks = 0;

  process(inputs: Float32Array[][]): boolean {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    for (const chunk of this.downsampler.process(channel)) {
      this.port.postMessage({ type: 'chunk', pcm: chunk.buffer }, [chunk.buffer]);
    }
    this.levelAcc = Math.max(this.levelAcc, rms(channel));
    this.levelBlocks += 1;
    if (this.levelBlocks >= 16) {
      this.port.postMessage({ type: 'level', value: this.levelAcc });
      this.levelAcc = 0;
      this.levelBlocks = 0;
    }
    return true;
  }
}

registerProcessor('pcm-capture', PcmCaptureProcessor);
