export const GRADES = ['again', 'hard', 'good', 'easy'] as const;
export type Grade = (typeof GRADES)[number];

export interface CardState {
  ease: number;
  intervalDays: number;
  reps: number;
  lapses: number;
}

export interface ScheduleResult extends CardState {
  dueAt: Date;
}

export const MIN_EASE = 1.3;
export const RELEARN_MINUTES = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * SM-2 based scheduler (T-40), Anki-style grades.
 * - again: lapse, ease −0.2, relearn in 10 minutes.
 * - hard: ease −0.15, interval ×1.2 (first review: 1 day).
 * - good: 1 day, then 3 days, then interval × ease.
 * - easy: ease +0.15, 3 days, then 6 days, then interval × ease × 1.3.
 */
export function schedule(state: CardState, grade: Grade, now: Date = new Date()): ScheduleResult {
  let { ease, intervalDays, reps, lapses } = state;

  if (grade === 'again') {
    lapses += 1;
    reps = 0;
    ease = Math.max(MIN_EASE, ease - 0.2);
    intervalDays = 0;
    return {
      ease: round2(ease),
      intervalDays,
      reps,
      lapses,
      dueAt: new Date(now.getTime() + RELEARN_MINUTES * 60 * 1000),
    };
  }

  if (grade === 'hard') {
    ease = Math.max(MIN_EASE, ease - 0.15);
    intervalDays = reps === 0 ? 1 : Math.max(intervalDays + 1, intervalDays * 1.2);
  } else if (grade === 'good') {
    intervalDays =
      reps === 0 ? 1 : reps === 1 ? 3 : Math.max(intervalDays + 1, intervalDays * ease);
  } else {
    ease += 0.15;
    intervalDays =
      reps === 0 ? 3 : reps === 1 ? 6 : Math.max(intervalDays + 1, intervalDays * ease * 1.3);
  }
  reps += 1;
  intervalDays = Math.round(intervalDays);
  return {
    ease: round2(ease),
    intervalDays,
    reps,
    lapses,
    dueAt: new Date(now.getTime() + intervalDays * DAY_MS),
  };
}
