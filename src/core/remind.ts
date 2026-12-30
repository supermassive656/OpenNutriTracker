// Welche Erinnerungen in den nächsten Tagen kommen. Reine Rechnung, damit testbar.
import type { State } from './state';
import { MIN, addDays, atDay, clock, dayKey, weekday } from './time';
import { running } from './fast';

export interface Reminder { id: number; at: Date; title: string; body: string }

const TYPES = ['wake', 'window', 'fast', 'snack', 'dinner', 'screens', 'training'] as const;
type Type = (typeof TYPES)[number];

export function remindersFor(s: State, now: Date, days = 4): Reminder[] {
  const out: Reminder[] = [], today = dayKey(now), r = s.reminders, p = s.plan;
  const id = (day: string, t: Type, i = 0) => (Math.floor(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8)) / 86_400_000) % 10_000) * 100 + TYPES.indexOf(t) * 10 + i;
  const add = (day: string, t: Type, at: Date, title: string, body: string, i = 0) => {
    if (r[t] && at.getTime() > now.getTime() + 30_000) out.push({ id: id(day, t, i), at, title, body });
  };
  const before = (d: Date, min: number) => new Date(d.getTime() - min * MIN);
  const eat = s.modules.essen !== 'aus';

  for (let i = 0; i < days; i++) {
    const day = addDays(today, i), m = s.marks[day] ?? {};
    const ate = (from: Date) => s.meals.some((x) => Date.parse(x.t) >= from.getTime() && dayKey(x.t) === day);
    if (s.modules.schlaf && !m.up) add(day, 'wake', atDay(day, p.wake.now), 'Aufstehen', 'Rollo hoch, Licht an, Wasser trinken.');
    if (eat && !ate(atDay(day, '05:00'))) add(day, 'window', atDay(day, p.eatFrom), `Essen ab ${p.eatFrom}`, 'Ein Teller, dann satt.');
    if (eat && !ate(before(atDay(day, p.snack), 90))) {
      const sweet = p.sweetDays.includes(weekday(day));
      add(day, 'snack', atDay(day, p.snack), 'Snack', sweet ? 'Süß-Tag: Eine kleine Packung ist drin.' : 'Skyr oder Jerky.');
    }
    if (eat && !ate(before(atDay(day, p.dinner), 75))) add(day, 'dinner', before(atDay(day, p.dinner), 15), 'Abendessen', `Küche zu um ${p.eatTo}.`);
    if (s.modules.training) s.exercises.forEach((e, k) => {
      const done = s.training.some((x) => x.id === e.id && dayKey(x.t) === day);
      if (e.days.includes(weekday(day)) && !done) add(day, 'training', atDay(day, e.at), e.name, `${e.min} Minuten.`, k % 10);
    });
    if (s.modules.schlaf && !m.off) add(day, 'screens', before(atDay(day, p.screensOff), 15), 'Noch 15 Minuten', `Um ${p.screensOff} ist der Bildschirm aus. Wecker auf ${p.wake.now}.`);
  }
  const f = running(s);
  if (f) {
    const at = new Date(Date.parse(f.start) + f.goal * 60 * MIN);
    add(dayKey(at), 'fast', at, `${f.goal} Stunden sind voll`, `Gefastet seit ${clock(f.start)}.`);
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}
