// Fasten-Timer. Läuft vom letzten Bissen bis zum nächsten.
import type { Fast, Meal, Plan, State } from './state';
import { MIN, addDays, atDay, clock, dayKey, dayWord, fmtDur, hm } from './time';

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

/** Letzte eingetragene Mahlzeit der letzten `h` Stunden. */
const lastMeal = (meals: Meal[], now: Date, h: number): Date | null => {
  const m = meals[meals.length - 1], d = m && new Date(m.t);
  return d && d <= now && now.getTime() - d.getTime() < h * 60 * MIN ? d : null;
};
/** Womit der Timer ohne Nachfrage beginnt: mit der letzten Mahlzeit von heute, sonst jetzt. */
export const guessStart = (s: Pick<State, 'meals'>, now: Date): Date => lastMeal(s.meals, now, 12) ?? now;

/** Ein früherer Beginn zum Nachtragen: letzte Mahlzeit, sonst wann die Küche zuletzt zumachte. */
export function earlier(s: Pick<State, 'meals' | 'plan'>, now: Date): { at: Date; what: string } | null {
  const m = lastMeal(s.meals, now, 20), late = now.getTime() - 5 * MIN;
  if (m) return m.getTime() < late ? { at: m, what: 'Letzte Mahlzeit' } : null;
  if (Number.isNaN(hm(s.plan.eatTo))) return null;
  let at = atDay(dayKey(now), s.plan.eatTo);
  if (at.getTime() > late) at = atDay(addDays(dayKey(now), -1), s.plan.eatTo);
  return now.getTime() - at.getTime() < 20 * 60 * MIN ? { at, what: 'Küche zu' } : null;
}

// --- Vorausschau: Wann bin ich fertig, und was heißt das für morgen? ------
export const GOALS = [13, 14, 16, 18, 20] as const;
/** 16 -> "16 Stunden", 17,2 -> "17 h 12" */
export const fmtGoal = (h: number) => (Number.isInteger(h) ? `${h} Stunden` : fmtDur(h * 60));
/** Wie das erste Essen des Tages heißt, je nachdem, wann das Fenster aufgeht. */
export const firstMeal = (from: string) => { const m = hm(from); return m < 10 * 60 + 30 ? 'Frühstück' : m <= 14 * 60 + 30 ? 'Mittagessen' : 'Essen'; };

type Window = Pick<Plan, 'eatFrom' | 'eatTo'>;
export const endOf = (start: Date, goal: number) => new Date(start.getTime() + goal * 60 * MIN);
/** "morgen um 10:30" */
export const when = (d: Date, now: Date) => `${dayWord(d, now)} um ${clock(d)}`;

/** Was die Endzeit für das Essen heißt. `total` nennt auch, wie lange es bis dahin wäre. */
export function fits(plan: Window, start: Date, goal: number, total = false): string {
  const end = endOf(start, goal), name = firstMeal(plan.eatFrom);
  if (end.getHours() < 6) return 'Das ist mitten in der Nacht.';
  const wait = (atDay(dayKey(end), plan.eatFrom).getTime() - end.getTime()) / MIN, h = goal * 60 + wait;
  if (Math.abs(wait) <= 3) return `Genau zum ${name}.`;
  if (wait < 0) return end > atDay(dayKey(end), plan.eatTo) ? 'Da ist die Küche schon zu.' : wait >= -90 ? `Passt zum ${name}.` : 'Das liegt in deiner Essenszeit.';
  return `${name} ist ab ${plan.eatFrom}${total && h <= 20 * 60 ? `, bis dahin sind es ${fmtDur(h)}` : ''}.`;
}

/** Stunden bis zum ersten Essen des nächsten Tages, wenn das ein sinnvolles Fasten ist (12 bis 20). */
export function untilMeal(plan: Window, start: Date): number | null {
  let at = atDay(dayKey(start), plan.eatFrom);
  for (let i = 1; i < 3 && at.getTime() - start.getTime() < 12 * 60 * MIN; i++) at = atDay(addDays(dayKey(start), i), plan.eatFrom);
  const h = Math.round((at.getTime() - start.getTime()) / MIN) / 60;
  return h >= 12 && h <= 20 ? h : null;
}

/** Abends der Moment, ab dem das Fasten genau bis zum ersten Essen reicht. Nie, bevor die Küche zu ist, und nie erst zum Schlafen. */
export function lastCall(plan: Window & Pick<Plan, 'fastGoal' | 'screensOff'>, day: string): Date {
  const to = atDay(day, plan.eatTo).getTime(), at = atDay(addDays(day, 1), plan.eatFrom).getTime() - plan.fastGoal * 60 * MIN, off = atDay(day, plan.screensOff).getTime() - 30 * MIN;
  return new Date(Math.max(to, Number.isNaN(off) ? at : Math.min(at, off)));
}
