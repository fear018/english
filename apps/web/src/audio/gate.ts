/**
 * VAD audio gate (R-05..R-07).
 * - R-05: audio passes only while VAD detects speech.
 * - R-06: on speech start, the last `prerollMs` of audio is released first (first word not cut).
 * - R-07: after speech end, audio keeps flowing for `tailMs` so STT can detect the utterance end.
 */
export interface GateOptions {
  chunkMs: number;
  prerollMs: number;
  tailMs: number;
}

export class AudioGate<T> {
  private readonly prerollChunks: number;
  private readonly tailChunks: number;
  private ring: T[] = [];
  private speaking = false;
  private tailLeft = 0;

  constructor(options: GateOptions) {
    this.prerollChunks = Math.ceil(options.prerollMs / options.chunkMs);
    this.tailChunks = Math.ceil(options.tailMs / options.chunkMs);
  }

  get isOpen(): boolean {
    return this.speaking || this.tailLeft > 0;
  }

  /** Returns the chunks to send right now (pre-roll is released by speechStart). */
  push(chunk: T): T[] {
    if (this.speaking) return [chunk];
    if (this.tailLeft > 0) {
      this.tailLeft -= 1;
      return [chunk];
    }
    this.ring.push(chunk);
    if (this.ring.length > this.prerollChunks) this.ring.shift();
    return [];
  }

  /** Speech started: returns the buffered pre-roll to send before live audio. */
  speechStart(): T[] {
    const wasOpen = this.isOpen;
    this.speaking = true;
    this.tailLeft = 0;
    const preroll = wasOpen ? [] : this.ring;
    this.ring = [];
    return preroll;
  }

  /** Speech ended (or VAD misfire): keep sending for the tail. */
  speechEnd(): void {
    if (!this.speaking) return;
    this.speaking = false;
    this.tailLeft = this.tailChunks;
  }

  reset(): void {
    this.ring = [];
    this.speaking = false;
    this.tailLeft = 0;
  }
}
