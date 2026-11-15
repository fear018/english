import { describe, expect, it } from 'vitest';
import { pickSpeaker } from './service.js';

describe('pickSpeaker', () => {
  it('is stable per session and varies across sessions', () => {
    expect(pickSpeaker('abc')).toBe(pickSpeaker('abc'));
    const speakers = new Set(
      Array.from({ length: 30 }, (_, i) =>
        pickSpeaker(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`),
      ),
    );
    expect(speakers.size).toBeGreaterThan(20);
    expect(pickSpeaker('abc')).toMatch(/^\w+, \d+, .+ in .+$/);
  });
});
