import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDeepgramUrl, handleDeepgramMessage } from './deepgram.js';
import { MockSttProvider } from './mock.js';
import type { SttEvents, SttFinalSegment } from './types.js';

function recorder() {
  const log: string[] = [];
  const finals: SttFinalSegment[] = [];
  const events: SttEvents = {
    onInterim: (text) => log.push(`interim:${text}`),
    onFinal: (segment) => {
      finals.push(segment);
      log.push(`final:${segment.text}`);
    },
    onUtteranceEnd: () => log.push('utterance_end'),
    onError: (error) => log.push(`error:${error.message}`),
    onClose: () => log.push('close'),
  };
  return { log, finals, events };
}

const streamOptions = { sampleRate: 16000, utteranceEndMs: 1200 };
const chunk100ms = Buffer.alloc(3200);

describe('MockSttProvider', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('replays a timed script in order', async () => {
    const { log, events } = recorder();
    const provider = new MockSttProvider({
      mode: 'timed',
      events: [
        { at: 100, type: 'interim', text: 'I usu' },
        { at: 400, type: 'final', text: 'I usually get up at seven.' },
        { at: 1700, type: 'utterance_end' },
      ],
    });
    const stream = await provider.open(streamOptions, events);
    await vi.advanceTimersByTimeAsync(2000);
    expect(log).toEqual(['interim:I usu', 'final:I usually get up at seven.', 'utterance_end']);
    await stream.close();
    expect(log.at(-1)).toBe('close');
  });

  it('emits one utterance per audio burst with word timestamps', async () => {
    const { log, finals, events } = recorder();
    const provider = new MockSttProvider({ mode: 'audio', utterances: ['One two three four.'] });
    const stream = await provider.open(streamOptions, events);
    for (let i = 0; i < 5; i++) {
      stream.push(chunk100ms);
      await vi.advanceTimersByTimeAsync(100);
    }
    await vi.advanceTimersByTimeAsync(1300);
    expect(log).toEqual(['interim:One two', 'final:One two three four.', 'utterance_end']);
    expect(finals[0]?.words).toHaveLength(4);
    expect(finals[0]?.words[0]?.start).toBe(0);
  });

  it('stops emitting after close', async () => {
    const { log, events } = recorder();
    const provider = new MockSttProvider({
      mode: 'timed',
      events: [{ at: 500, type: 'interim', text: 'late' }],
    });
    const stream = await provider.open(streamOptions, events);
    await stream.close();
    await vi.advanceTimersByTimeAsync(1000);
    expect(log).toEqual(['close']);
  });
});

describe('Deepgram adapter', () => {
  it('builds the streaming URL with utterance end of at least 1000 ms', () => {
    const url = new URL(
      buildDeepgramUrl(
        { apiKey: 'k', model: 'nova-3' },
        { sampleRate: 16000, utteranceEndMs: 800 },
      ),
    );
    expect(url.host).toBe('api.deepgram.com');
    expect(url.searchParams.get('model')).toBe('nova-3');
    expect(url.searchParams.get('encoding')).toBe('linear16');
    expect(url.searchParams.get('sample_rate')).toBe('16000');
    expect(url.searchParams.get('interim_results')).toBe('true');
    expect(url.searchParams.get('utterance_end_ms')).toBe('1000');
  });

  it('maps Results and UtteranceEnd messages to events', () => {
    const { log, finals, events } = recorder();
    handleDeepgramMessage(
      JSON.stringify({
        type: 'Results',
        is_final: false,
        start: 0,
        duration: 0.5,
        channel: { alternatives: [{ transcript: 'I usually' }] },
      }),
      0,
      events,
    );
    handleDeepgramMessage(
      JSON.stringify({
        type: 'Results',
        is_final: true,
        start: 1.0,
        duration: 1.5,
        channel: {
          alternatives: [
            {
              transcript: 'i usually get up',
              words: [
                { word: 'i', punctuated_word: 'I', start: 1.0, end: 1.1, confidence: 0.9 },
                { word: 'usually', start: 1.1, end: 1.6 },
              ],
            },
          ],
        },
      }),
      500,
      events,
    );
    handleDeepgramMessage(JSON.stringify({ type: 'UtteranceEnd', last_word_end: 2.5 }), 0, events);
    handleDeepgramMessage(JSON.stringify({ type: 'Metadata' }), 0, events);
    handleDeepgramMessage('not json', 0, events);
    handleDeepgramMessage(
      JSON.stringify({
        type: 'Results',
        is_final: true,
        start: 0,
        duration: 1,
        channel: { alternatives: [{ transcript: '' }] },
      }),
      0,
      events,
    );

    expect(log).toEqual(['interim:I usually', 'final:i usually get up', 'utterance_end']);
    expect(finals[0]).toMatchObject({ startMs: 1500, endMs: 3000 });
    expect(finals[0]?.words[0]).toEqual({ word: 'I', start: 1500, end: 1600, confidence: 0.9 });
  });
});
