import { describe, expect, it } from 'vitest';
import { buildSrt, formatSrtTime } from './srt.js';

function words(text: string, start: number, step = 300) {
  return text
    .split(' ')
    .map((word, i) => ({ word, start: start + i * step, end: start + i * step + 250 }));
}

describe('formatSrtTime', () => {
  it('formats hours, minutes, seconds and milliseconds', () => {
    expect(formatSrtTime(0)).toBe('00:00:00,000');
    expect(formatSrtTime(3_723_045)).toBe('01:02:03,045');
  });
});

describe('buildSrt (T-48)', () => {
  it('splits cues at sentence ends and long pauses', () => {
    const srt = buildSrt([
      ...words('Hi everyone.', 0),
      ...words('Today I want to tell you', 1000),
      ...words('about my Monday.', 5000),
    ]);
    expect(srt).toBe(
      [
        '1',
        '00:00:00,000 --> 00:00:00,550',
        'Hi everyone.',
        '',
        '2',
        '00:00:01,000 --> 00:00:02,750',
        'Today I want to tell you',
        '',
        '3',
        '00:00:05,000 --> 00:00:05,850',
        'about my Monday.',
        '',
      ].join('\n'),
    );
  });

  it('limits cue duration and wraps long cues into two lines', () => {
    const long = words(
      'so this morning I was walking to the station with my headphones on and I was listening to a podcast',
      0,
      200,
    );
    const srt = buildSrt(long, { maxChars: 60, maxDurationMs: 3000, gapMs: 800 });
    const cues = srt.trim().split('\n\n');
    expect(cues.length).toBeGreaterThan(1);
    for (const cue of cues) {
      const lines = cue.split('\n').slice(2);
      expect(lines.length).toBeLessThanOrEqual(2);
      for (const line of lines) expect(line.length).toBeLessThanOrEqual(30 + 15);
    }
  });

  it('returns an empty string without words', () => {
    expect(buildSrt([])).toBe('');
  });
});
