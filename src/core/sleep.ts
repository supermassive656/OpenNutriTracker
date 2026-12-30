import type { Sleep } from './state';
import { DAY_START_MIN, addDays, dayKey, minOfDay } from './time';

export interface Night { day: string; bed: number; wake: number; min: number } // bed/wake in Minuten seit 18:00

/** Minuten seit 18 Uhr: Damit liegen Einschlaf- und Aufwachzeit auf einer Achse. */
export function since18(iso: string): number {
  const d = new Date(iso);
  return (d.getHours() * 60 + d.getMinutes() - 18 * 60 + 1440) % 1440;
}

/** Die Nacht zählt zum Tag des Aufwachens. Die längste Schlafphase gewinnt, Nickerchen fallen weg. */
export function nights(sleep: Sleep[], today: string, n = 14): (Night | null)[] {
  const by = new Map<string, Sleep>();
  for (const s of sleep) {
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

/** Schlaf aus "Bildschirm aus" und "Ich bin auf", falls keine Uhr Daten liefert. */
export function sleepFromMarks(off: string | undefined, up: string | undefined): Sleep | null {
  if (!off || !up) return null;
  const min = (Date.parse(up) - Date.parse(off)) / 60_000 - 15;
  return min > 60 && min < 16 * 60 ? { bed: new Date(Date.parse(off) + 15 * 60_000).toISOString(), wake: up, min: Math.round(min), src: 'hand' } : null;
}
export { minOfDay };
