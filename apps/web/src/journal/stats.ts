import { MOODS, type Mood } from '@dreamjar/shared';

/** Local YYYY-MM-DD for a Date (not UTC). */
export function ymd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

/**
 * Consecutive days with a dream, counting back from today.
 * If today has no dream yet, the streak still counts from yesterday (it isn't broken until tonight).
 */
export function currentStreak(dates: Iterable<string>, today = new Date()): number {
  const set = new Set(dates);
  let day = set.has(ymd(today)) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(ymd(day))) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

/** The current week (Monday first) with whether each day has a dream. */
export function weekDays(dates: Iterable<string>, today = new Date()): { date: string; label: string; has: boolean; isToday: boolean; future: boolean }[] {
  const set = new Set(dates);
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  const todayStr = ymd(today);
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i);
    const date = ymd(d);
    return {
      date,
      label: d.toLocaleDateString(undefined, { weekday: 'narrow' }),
      has: set.has(date),
      isToday: date === todayStr,
      future: date > todayStr,
    };
  });
}

/** Mood counts over the last `days` days, plus the most common mood (null if no dreams). */
export function moodSummary(dreams: { dream_date: string; mood: Mood }[], days = 30, today = new Date()) {
  const since = ymd(addDays(today, -(days - 1)));
  const counts = Object.fromEntries(MOODS.map((m) => [m, 0])) as Record<Mood, number>;
  let total = 0;
  for (const d of dreams) {
    if (d.dream_date >= since) {
      counts[d.mood]++;
      total++;
    }
  }
  const top = total ? MOODS.reduce((a, b) => (counts[b] > counts[a] ? b : a)) : null;
  return { counts, total, top };
}
