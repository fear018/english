import { useSyncExternalStore } from 'react';
import { polishVoice, spokenText, voiceStatus, type VoiceStatus } from './voice';

const synth: SpeechSynthesis | undefined =
  'speechSynthesis' in window ? window.speechSynthesis : undefined;

/** A little slower than normal speech: the learner repeats after it. */
const RATE = 0.8;

/** Says Polish lines one after another with the browser's own voice (free, no network API). */
export function speak(lines: string[]): void {
  if (!synth) return;
  synth.cancel();
  const voice = polishVoice(synth.getVoices());
  for (const line of lines) {
    const utterance = new SpeechSynthesisUtterance(spokenText(line));
    utterance.lang = 'pl-PL';
    utterance.rate = RATE;
    if (voice) utterance.voice = voice;
    synth.speak(utterance);
  }
}

export function stopSpeaking(): void {
  synth?.cancel();
}

function subscribe(onChange: () => void): () => void {
  synth?.addEventListener('voiceschanged', onChange);
  return () => synth?.removeEventListener('voiceschanged', onChange);
}

export function useVoiceStatus(): VoiceStatus {
  return useSyncExternalStore(subscribe, () => voiceStatus(synth?.getVoices()));
}
