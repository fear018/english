/**
 * Streaming downsampler: float32 audio at `inputRate` → PCM16 at `outputRate`, emitted in fixed
 * chunks (100 ms at 16 kHz = 1600 samples). Averages the input samples that fall into each output
 * sample (cheap low-pass), keeping fractional position across calls.
 */
export class Downsampler {
  private readonly ratio: number;
  private position = 0;
  private acc = 0;
  private accCount = 0;
  private chunk: Int16Array;
  private chunkIndex = 0;

  constructor(
    readonly inputRate: number,
    readonly outputRate: number,
    readonly chunkSamples: number,
  ) {
    if (inputRate < outputRate) throw new Error('Upsampling is not supported');
    this.ratio = inputRate / outputRate;
    this.chunk = new Int16Array(chunkSamples);
  }

  /** Feeds input samples; returns zero or more complete PCM16 chunks. */
  process(input: Float32Array): Int16Array[] {
    const out: Int16Array[] = [];
    for (const raw of input) {
      const sample = Number.isFinite(raw) ? raw : 0;
      this.acc += sample;
      this.accCount += 1;
      this.position += 1;
      if (this.position >= this.ratio) {
        this.position -= this.ratio;
        const value = this.acc / this.accCount;
        this.acc = 0;
        this.accCount = 0;
        this.chunk[this.chunkIndex++] = floatToInt16(value);
        if (this.chunkIndex === this.chunkSamples) {
          out.push(this.chunk);
          this.chunk = new Int16Array(this.chunkSamples);
          this.chunkIndex = 0;
        }
      }
    }
    return out;
  }
}

export function floatToInt16(value: number): number {
  const clamped = Math.max(-1, Math.min(1, value));
  return clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
}

/** Root mean square of a block, 0..1. */
export function rms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (const s of samples) sum += s * s;
  return Math.sqrt(sum / samples.length);
}
