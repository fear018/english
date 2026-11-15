import type { HintLevel } from '@engt/shared';

export type HintTrigger = 'silence' | 'manual';

export interface HintPolicyOptions {
  /** Effective level 3 cap for the session (R-13 after fading R-20). */
  maxL3: number;
  /** Level 3 only on manual request (R-21). */
  l3ManualOnly: boolean;
  /** Level 3 hints already shown in this session (resumed sessions). */
  l3Used?: number;
}

/**
 * Which hint level to show (T-30).
 * R-11: first hint in a turn is level 1, each next trigger escalates 1 → 2 → 3.
 * R-13: after the session cap, escalation stops at level 2.
 * R-21: in manual-only mode, silence never escalates to level 3.
 */
export class HintPolicy {
  private turnLevel = 0;
  private l3Used: number;

  constructor(private readonly options: HintPolicyOptions) {
    this.l3Used = options.l3Used ?? 0;
  }

  get level3Used(): number {
    return this.l3Used;
  }

  get currentTurnLevel(): number {
    return this.turnLevel;
  }

  /** The level the next hint in this turn should have. */
  nextLevel(trigger: HintTrigger): HintLevel {
    const wanted = Math.min(this.turnLevel + 1, 3);
    if (wanted < 3) return wanted === 1 ? 1 : 2;
    const capReached = this.l3Used >= this.options.maxL3;
    const blockedBySilence = this.options.l3ManualOnly && trigger === 'silence';
    return capReached || blockedBySilence ? 2 : 3;
  }

  /** Call after a hint of `level` was shown. */
  record(level: HintLevel): void {
    this.turnLevel = Math.max(this.turnLevel, level);
    if (level === 3) this.l3Used += 1;
  }

  /** A new user turn begins (the AI asked something new). */
  newTurn(): void {
    this.turnLevel = 0;
  }
}

/** R-12: maximum words per hint level. */
export const HINT_MAX_WORDS: Record<HintLevel, number> = { 1: 4, 2: 8, 3: 20 };

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Trims a hint to the R-12 word limit (keeps a trailing "..." for starters). */
export function enforceHintLength(text: string, level: HintLevel): string {
  const cleaned = text.trim().replace(/^["'“”]+|["'“”]+$/g, '');
  const words = cleaned.split(/\s+/).filter(Boolean);
  const max = HINT_MAX_WORDS[level];
  if (words.length <= max) return cleaned;
  if (level === 1) {
    // Keep the first complete idea ("hit snooze or get up early" → "hit snooze").
    const firstIdea = cleaned.split(/,|;|\s+or\s+|\s+and\s+/i)[0]?.trim() ?? '';
    const ideaWords = firstIdea.split(/\s+/).filter(Boolean);
    if (ideaWords.length > 0 && ideaWords.length <= max) return firstIdea;
  }
  const cut = words
    .slice(0, max)
    .join(' ')
    .replace(/[,;:]$/, '');
  return level === 2 ? `${cut}...` : cut;
}
