// Fasten-Timer. Läuft vom letzten Bissen bis zum nächsten.
import type { Fast, State } from './state';
import { DAY_MS, MIN, atDay, dayKey, addDays, hm } from './time';

export interface FastNow { on: true; start: Date; goalAt: Date; min: number; goalMin: number; part: number; done: boolean }
export interface EatNow { on: false; since?: Date; until: Date; from: Date; part: number; leftMin: number; late: boolean }

export const running = (s: Pick<State, 'fasts'>): Fast | undefined => {
  const f = s.fasts[s.fasts.length - 1];
  return f && !f.end ? f : undefined;
};

export function fastState(s: Pick<State, 'fasts' | 'plan'>, now: Date): FastNow | EatNow {
  const f = running(s);
  if (f) {
    const start = new Date(f.start), goalMin = f.goal * 60;
    const min = Math.max(0, (now.getTime() - start.getTime()) / MIN);
    return { on: true, start, goalAt: new Date(start.getTime() + goalMin * MIN), min, goalMin, part: Math.min(1, min / goalMin), done: min >= goalMin };
  }
  const last = s.fasts[s.fasts.length - 1];
  const day = dayKey(now);
  let from = atDay(day, s.plan.eatFrom);
  const until = atDay(day, s.plan.eatTo);
  // Wer heute früher oder später angefangen hat zu essen, für den zählt der echte Beginn.
  const since = last?.end ? new Date(last.end) : undefined;
  if (since && dayKey(since) === day && since < until) from = since;
  const span = Math.max(1, until.getTime() - from.getTime());
  const leftMin = (until.getTime() - now.getTime()) / MIN;
  return { on: false, since, from, until, part: Math.max(0, Math.min(1, (now.getTime() - from.getTime()) / span)), leftMin, late: leftMin < 0 };
}

export function startFast(fasts: Fast[], at: Date, goal: number): Fast[] {
  const open = fasts[fasts.length - 1];
  if (open && !open.end) return [...fasts.slice(0, -1), { ...open, start: at.toISOString(), goal }];
  return [...fasts, { start: at.toISOString(), goal }];
}

export function endFast(fasts: Fast[], at: Date): Fast[] {
  const open = fasts[fasts.length - 1];
  if (!open || open.end) return fasts;
  // Unter einer Stunde war es ein Fehlgriff und kein Fasten.
  if (at.getTime() - Date.parse(open.start) < 60 * MIN) return fasts.slice(0, -1);
  return [...fasts.slice(0, -1), { ...open, end: at.toISOString() }];
}

export const fastHours = (f: Fast, now = new Date()) =>
  ((f.end ? Date.parse(f.end) : now.getTime()) - Date.parse(f.start)) / 3_600_000;

/** Die letzten n Tage, längstes beendetes Fasten je Tag (Tag des Endes). */
export function fastDays(fasts: Fast[], today: string, n = 14): { day: string; h: number; goal: number }[] {
  const by = new Map<string, { h: number; goal: number }>();
  for (const f of fasts) {
    if (!f.end) continue;
    const d = dayKey(f.end), h = fastHours(f);
    if (h > (by.get(d)?.h ?? 0)) by.set(d, { h, goal: f.goal });
  }
  return Array.from({ length: n }, (_, i) => {
    const day = addDays(today, i - n + 1);
    return { day, h: by.get(day)?.h ?? 0, goal: by.get(day)?.goal ?? 0 };
  });
}

/** Vorschlag, wann das Fasten begann: letzte Mahlzeit, sonst Ende des Fensters, nie in der Zukunft. */
export function guessStart(s: Pick<State, 'meals' | 'plan'>, now: Date): Date {
  const last = s.meals[s.meals.length - 1];
  if (last && now.getTime() - Date.parse(last.t) < DAY_MS / 2) return new Date(last.t);
  const end = atDay(dayKey(now), s.plan.eatTo);
  if (end <= now && now.getTime() - end.getTime() < DAY_MS / 2 && !Number.isNaN(hm(s.plan.eatTo))) return end;
  return now;
}
