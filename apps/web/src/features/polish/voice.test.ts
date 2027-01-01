import { describe, expect, it } from 'vitest';
import { polishVoice, spokenText, voiceStatus } from './voice';

describe('voiceStatus', () => {
  it('finds a Polish voice in both spellings of the language code', () => {
    expect(voiceStatus([{ lang: 'en-US' }, { lang: 'pl-PL' }])).toBe('ready');
    expect(polishVoice([{ lang: 'en_US' }, { lang: 'pl_PL' }])).toEqual({ lang: 'pl_PL' });
  });

  it('tells a missing voice from voices that are not loaded and from no speech at all', () => {
    expect(voiceStatus([{ lang: 'en-US' }])).toBe('missing');
    expect(voiceStatus([])).toBe('loading');
    expect(voiceStatus(undefined)).toBe('unsupported');
  });
});

describe('spokenText', () => {
  it('makes a pause for the arrow between two forms', () => {
    expect(spokenText('okno → okien')).toBe('okno, okien');
  });

  it('drops bold marks and the dots of a pattern', () => {
    expect(spokenText('**Jestem** w…')).toBe('Jestem w');
  });
});
