import { describe, expect, it } from 'vitest';
import { AudioGate } from './gate';

function gate() {
  return new AudioGate<number>({ chunkMs: 100, prerollMs: 300, tailMs: 1500 });
}

describe('AudioGate', () => {
  it('R-05: sends nothing during silence', () => {
    const g = gate();
    const sent = [1, 2, 3, 4, 5].flatMap((c) => g.push(c));
    expect(sent).toEqual([]);
  });

  it('R-06: releases the last 300 ms of audio on speech start', () => {
    const g = gate();
    [1, 2, 3, 4, 5].forEach((c) => g.push(c));
    expect(g.speechStart()).toEqual([3, 4, 5]);
    expect(g.push(6)).toEqual([6]);
  });

  it('R-07: keeps sending 1500 ms after speech end, then stops', () => {
    const g = gate();
    g.speechStart();
    g.push(1);
    g.speechEnd();
    const tail = Array.from({ length: 20 }, (_, i) => g.push(100 + i)).flat();
    expect(tail).toHaveLength(15);
    expect(tail[0]).toBe(100);
    expect(g.isOpen).toBe(false);
  });

  it('speech resuming during the tail continues without a duplicate pre-roll', () => {
    const g = gate();
    g.speechStart();
    g.speechEnd();
    g.push(1);
    g.push(2);
    expect(g.speechStart()).toEqual([]);
    expect(g.push(3)).toEqual([3]);
  });

  it('builds a fresh pre-roll after the tail ends', () => {
    const g = gate();
    g.speechStart();
    g.speechEnd();
    for (let i = 0; i < 15; i++) g.push(i);
    [50, 51, 52, 53].forEach((c) => g.push(c));
    expect(g.speechStart()).toEqual([51, 52, 53]);
  });

  it('ignores speech end without speech start', () => {
    const g = gate();
    g.speechEnd();
    expect(g.isOpen).toBe(false);
  });
});
