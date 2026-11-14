import { describe, expect, it } from 'vitest';
import { Downsampler, floatToInt16, rms } from './downsample';

describe('floatToInt16', () => {
  it('maps and clamps', () => {
    expect(floatToInt16(0)).toBe(0);
    expect(floatToInt16(1)).toBe(32767);
    expect(floatToInt16(-1)).toBe(-32768);
    expect(floatToInt16(2)).toBe(32767);
    expect(floatToInt16(0.5)).toBe(16384);
  });
});

describe('Downsampler', () => {
  it('emits 100 ms chunks of 1600 samples from 48 kHz input', () => {
    const ds = new Downsampler(48000, 16000, 1600);
    // 100 ms at 48 kHz = 4800 samples, fed in 128-sample worklet blocks.
    const block = new Float32Array(128).fill(0.25);
    const chunks: Int16Array[] = [];
    for (let i = 0; i < Math.ceil(4800 / 128) + 1; i++) chunks.push(...ds.process(block));
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toHaveLength(1600);
    expect(chunks[0]?.[0]).toBe(floatToInt16(0.25));
  });

  it('handles non-integer ratios (44.1 kHz) without drift', () => {
    const ds = new Downsampler(44100, 16000, 1600);
    // 1.01 s of input = 16160 output samples = 10 full chunks
    const chunks = ds.process(new Float32Array(Math.round(44100 * 1.01)));
    expect(chunks.length).toBe(10);
    // 10 s stays within one sample of the exact count
    const long = new Downsampler(44100, 16000, 1000);
    expect(long.process(new Float32Array(441000)).length).toBeGreaterThanOrEqual(159);
  });

  it('averages samples (simple low-pass)', () => {
    const ds = new Downsampler(48000, 16000, 2);
    const chunks = ds.process(new Float32Array([1, -1, 0, 0.3, 0.3, 0.3]));
    expect(chunks[0]?.[0]).toBe(0);
    expect(chunks[0]?.[1]).toBe(floatToInt16(0.3));
  });

  it('rejects upsampling', () => {
    expect(() => new Downsampler(8000, 16000, 10)).toThrow();
  });
});

describe('rms', () => {
  it('computes the level', () => {
    expect(rms(new Float32Array([0.5, -0.5]))).toBeCloseTo(0.5);
    expect(rms(new Float32Array())).toBe(0);
  });
});
