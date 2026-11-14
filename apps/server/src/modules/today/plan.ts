/** ISO weekday (1 = Monday ... 7 = Sunday) in local time. */
export function isoWeekday(date: Date): number {
  const day = date.getDay();
  return day === 0 ? 7 : day;
}

/** Local calendar date as YYYY-MM-DD. */
export function localDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Weekly loop: vlog on the vlog day, practice on practice days, otherwise rest (review daily). */
export function plannedActivity(
  weekday: number,
  settings: { practiceDays: number[]; vlogDay: number },
): 'practice' | 'vlog' | 'rest' {
  if (weekday === settings.vlogDay) return 'vlog';
  if (settings.practiceDays.includes(weekday)) return 'practice';
  return 'rest';
}

/**
 * Consecutive active days ending today (or yesterday if today has no activity yet).
 * `activeDays` are local date keys.
 */
export function streak(activeDays: Iterable<string>, now: Date): number {
  const days = new Set(activeDays);
  const cursor = new Date(now);
  if (!days.has(localDateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let count = 0;
  while (days.has(localDateKey(cursor))) {
    count += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

/** Monday 00:00 local time of the week containing `date`. */
export function startOfIsoWeek(date: Date): Date {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (isoWeekday(start) - 1));
  return start;
}
