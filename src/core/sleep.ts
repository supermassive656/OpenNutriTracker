import type { Marks, Sleep } from './state';
import { DAY_START_MIN, addDays, dayKey, minOfDay } from './time';

export interface Night { day: string; bed: number; wake: number; min: number } // bed/wake in Minuten seit 18:00

/** Minuten seit 18 Uhr: Damit liegen Einschlaf- und Aufwachzeit auf einer Achse. */
export function since18(iso: string): number {
  const d = new Date(iso);
  return (d.getHours() * 60 + d.getMinutes() - 18 * 60 + 1440) % 1440;
}

/** Die Nacht zählt zum Tag des Aufwachens. Die längste Schlafphase gewinnt, Nickerchen fallen weg. */
export function nights(sleep: Sleep[], today: string, n = 14): (Night | null)[] {
  const by = new Map<string, Sleep>(), ab = addDays(today, -n - 1); // als Text verglichen, damit Jahre voller alter Nächte nichts kosten
  for (const s of sleep) {
    if (s.wake < ab) continue;
    const d = dayKey(s.wake, DAY_START_MIN - 120), old = by.get(d);
    // Eine Uhr misst genauer als der Tipp auf "Ich bin auf".
    const rank = (x: Sleep) => (x.src === 'hand' ? 0 : 1);
    if (!old || rank(s) > rank(old) || (rank(s) === rank(old) && s.min > old.min)) by.set(d, s);
  }
  return Array.from({ length: n }, (_, i) => {
    const day = addDays(today, i - n + 1), s = by.get(day);
    return s ? { day, bed: since18(s.bed), wake: since18(s.wake), min: s.min } : null;
  });
}

export interface SleepStats { n: number; avg: number; bed: number; wake: number; spread: number }

const median = (a: number[]) => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m]! : (b[m - 1]! + b[m]!) / 2; };

export function sleepStats(list: (Night | null)[]): SleepStats | null {
  const x = list.filter((n): n is Night => !!n);
  if (!x.length) return null;
  const wake = median(x.map((n) => n.wake));
  return {
    n: x.length,
    avg: x.reduce((a, b) => a + b.min, 0) / x.length,
    bed: median(x.map((n) => n.bed)),
    wake,
    spread: median(x.map((n) => Math.abs(n.wake - wake))),
  };
}

/** Wann die Uhr an diesem Tag das Aufwachen gemessen hat. */
export function wokeAt(sleep: Sleep[], day: string): string | undefined {
  return sleep.filter((s) => s.src !== 'hand' && dayKey(s.wake, DAY_START_MIN - 120) === day).sort((a, b) => b.min - a.min)[0]?.wake;
}

/** Vergangene Tage ohne Tipp auf "Ich bin auf": Dann zählt die Uhr. Heute bleibt offen, es könnte ja weitergeschlafen werden. */
export function fillUps(sleep: Sleep[], marks: Record<string, Marks>, today: string, since: string): Record<string, Marks> {
  let out = marks;
  for (let i = 1; i <= 14; i++) {
    const day = addDays(today, -i), up = wokeAt(sleep, day);
    if (day >= since && up && !marks[day]?.up) out = { ...out, [day]: { ...out[day], up } };
  }
  return out;
}

/** Schlaf aus "Bildschirm aus" und "Ich bin auf", falls keine Uhr Daten liefert. */
export function sleepFromMarks(off: string | undefined, up: string | undefined): Sleep | null {
  if (!off || !up) return null;
  const min = (Date.parse(up) - Date.parse(off)) / 60_000 - 15;
  return min > 60 && min < 16 * 60 ? { bed: new Date(Date.parse(off) + 15 * 60_000).toISOString(), wake: up, min: Math.round(min), src: 'hand' } : null;
}
export { minOfDay };
