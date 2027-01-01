type Voice = Pick<SpeechSynthesisVoice, 'lang'>;

const isPolish = (voice: Voice) => /^pl\b/i.test(voice.lang.replace('_', '-'));

export function polishVoice<T extends Voice>(voices: readonly T[]): T | undefined {
  return voices.find(isPolish);
}

export type VoiceStatus = 'ready' | 'missing' | 'loading' | 'unsupported';

/** An empty list means the browser has not loaded its voices yet. */
export function voiceStatus(voices: readonly Voice[] | undefined): VoiceStatus {
  if (!voices) return 'unsupported';
  if (voices.length === 0) return 'loading';
  return polishVoice(voices) ? 'ready' : 'missing';
}

/** What the voice should say: no bold marks, no trailing "…" of a pattern ("Jestem w…"), a pause for "→". */
export function spokenText(pl: string): string {
  return pl.replaceAll('**', '').replaceAll('…', '').replaceAll(' →', ',').trim();
}
