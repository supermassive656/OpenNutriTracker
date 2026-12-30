// Der Wochenblick: sieben Tage gegen die sieben davor.
import type { State } from './state';
import { MIN, addDays, atDay, dayKey, hm, minOfDay } from './time';
import { daily, trendAt } from './trend';
import { nights, sleepStats } from './sleep';
import { fastDays } from './fast';

export interface Week {
  kg: number | null;              // Änderung des Trends
  sleep: number | null;           // Minuten im Schnitt
  up: { hit: number; of: number };   // Aufstehziel erreicht, an wie vielen bekannten Tagen
  fast: { hit: number; of: number };
  steps: number | null;
  meals: number;                  // Tage mit Einträgen
}

/** Sieben Tage, die mit `end` aufhören. */
export function week(s: State, end: string): Week {
  const days = Array.from({ length: 7 }, (_, i) => addDays(end, i - 6)), pts = daily(s.weights);
  const has = (from: string, to: string) => pts.some((p) => p.day >= from && p.day <= to);
  // Nur vergleichen, wenn am Anfang und am Ende der Woche wirklich gewogen wurde.
  const a = has(addDays(end, -10), addDays(end, -4)) ? trendAt(addDays(end, -7), pts) : null, b = has(addDays(end, -3), end) ? trendAt(end, pts) : null;
  const goal = hm(s.plan.wake.now), ups = days.filter((d) => s.marks[d]?.up);
  const fasts = fastDays(s.fasts, end, 7), steps = days.map((d) => s.steps[d]).filter((x): x is number => !!x);
  return {
    kg: a && b ? b.kg - a.kg : null,
    sleep: sleepStats(nights(s.sleep, end, 7))?.avg ?? null,
    up: { hit: ups.filter((d) => minOfDay(s.marks[d]!.up!) <= minOfDay(atDay(d, goal)) + 20).length, of: ups.length },
    fast: { hit: fasts.filter((f) => f.h > 0 && f.h >= f.goal - 1 / 60).length, of: fasts.filter((f) => f.h > 0).length },
    steps: steps.length ? steps.reduce((x, y) => x + y, 0) / steps.length : null,
    meals: new Set(s.meals.filter((m) => days.includes(dayKey(m.t))).map((m) => dayKey(m.t))).size,
  };
}

/** Am Sonntag ab 17 Uhr, einmal. */
export function weekDue(s: State, now: Date): boolean {
  const day = dayKey(now);
  return new Date(atDay(day, '12:00')).getDay() === 0 && now.getTime() >= atDay(day, '17:00').getTime() && !s.marks[day]?.week
    && s.weights.length + s.sleep.length + s.fasts.length > 5;
}
export { MIN };
