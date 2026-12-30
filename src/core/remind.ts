// Welche Erinnerungen in den nächsten Tagen kommen. Reine Rechnung, damit testbar.
import type { State } from './state';
import { MIN, addDays, atDay, clock, dayKey, dayWord, fmtDur, weekday } from './time';
import { endOf, firstMeal, fits, fmtGoal, lastCall, running } from './fast';

/** `go`: was sich öffnet, wenn man die Mitteilung antippt. */
export type Go = 'fasten' | 'essen' | 'snack' | 'abend';
export interface Reminder { id: number; at: Date; title: string; body: string; go?: Go }

const TYPES = ['wake', 'window', 'fast', 'snack', 'dinner', 'screens', 'training', 'start'] as const;
type Type = (typeof TYPES)[number];

const Tag = (s: string) => s[0]!.toUpperCase() + s.slice(1);

// Android zeigt zugeklappt rund 30 Zeichen Titel und 36 Zeichen Text. Die Uhrzeit muss da hineinpassen.
export function remindersFor(s: State, now: Date, days = 4): Reminder[] {
  const out: Reminder[] = [], today = dayKey(now), r = s.reminders, p = s.plan;
  const id = (day: string, t: Type, i = 0) => (Math.floor(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8)) / 86_400_000) % 10_000) * 100 + TYPES.indexOf(t) * 10 + i;
  const add = (day: string, t: Type, at: Date, title: string, body: string, go?: Go, i = 0) => {
    if (r[t] && at.getTime() > now.getTime() + 30_000) out.push({ id: id(day, t, i), at, title, body, ...(go ? { go } : {}) });
  };
  const before = (d: Date, min: number) => new Date(d.getTime() - min * MIN);
  const eat = s.modules.essen !== 'aus', f = running(s), full = f && endOf(new Date(f.start), f.goal);

  for (let i = 0; i < days; i++) {
    const day = addDays(today, i), m = s.marks[day] ?? {};
    const ate = (from: Date) => s.meals.some((x) => Date.parse(x.t) >= from.getTime() && dayKey(x.t) === day);
    if (s.modules.schlaf && !m.up) add(day, 'wake', atDay(day, p.wake.now), 'Aufstehen', 'Rollo hoch, Licht an, Wasser trinken.');
    if (eat && !ate(atDay(day, '05:00'))) add(day, 'window', atDay(day, p.eatFrom), `Essen ab ${p.eatFrom}`, 'Ein Teller, dann satt.', 'essen');
    if (eat && !ate(before(atDay(day, p.snack), 90))) {
      const sweet = p.sweetDays.includes(weekday(day));
      add(day, 'snack', atDay(day, p.snack), 'Snack', sweet ? 'Süß-Tag: Eine kleine Packung ist drin.' : 'Skyr oder Jerky.', 'snack');
    }
    if (eat && !ate(before(atDay(day, p.dinner), 75))) add(day, 'dinner', before(atDay(day, p.dinner), 15), 'Abendessen', r.start ? `Küche zu um ${p.eatTo}, ${fmtDur(p.fastGoal * 60)} bis ${clock(endOf(atDay(day, p.eatTo), p.fastGoal))}.` : `Küche zu um ${p.eatTo}.`, 'abend');
    if (eat) {
      // Einmal am Abend, wenn noch nichts läuft: Das ist der Moment, ab dem es genau bis zum ersten Essen reicht.
      const at = lastCall(p, day), end = endOf(at, p.fastGoal);
      if (!full || full < at) add(day, 'start', at, `Jetzt fasten? Fertig um ${clock(end)}`, `${Tag(dayWord(end, at))}: ${fits(p, at, p.fastGoal)}`, 'fasten');
    }
    if (s.modules.training) s.exercises.forEach((e, k) => {
      const done = s.training.some((x) => x.id === e.id && dayKey(x.t) === day);
      if (e.days.includes(weekday(day)) && !done) add(day, 'training', atDay(day, e.at), e.name, `${e.min} Minuten.`, undefined, k % 10);
    });
    if (s.modules.schlaf && !m.off) add(day, 'screens', before(atDay(day, p.screensOff), 15), 'Noch 15 Minuten', `Bildschirm aus um ${p.screensOff}, Wecker ${p.wake.now}.`);
  }
  if (f && full) {
    const early = full < atDay(dayKey(full), p.eatFrom);
    add(dayKey(full), 'fast', full, `${fmtGoal(f.goal)} sind voll`, early ? `${firstMeal(p.eatFrom)} ist ab ${p.eatFrom}.` : `Gefastet seit ${clock(f.start)}.`, 'fasten');
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}
