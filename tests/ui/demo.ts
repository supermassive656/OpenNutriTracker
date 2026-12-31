// Ausgedachter Stand für Bilder und Klicktests. Gehört zu niemandem.
import type { State } from '../../src/core/state';
import { defaults } from '../../src/core/state';
import { addDays, atDay, dayKey, weekday } from '../../src/core/time';

const wob = (i: number) => Math.sin(i * 12.9898) * 0.5 + Math.sin(i * 4.1) * 0.3;

export function demo(at: Date, o: { days?: number; startKg?: number; goalKg?: number; perDay?: number; kcal?: boolean; fasting?: boolean; /** Die letzten zwölf Nächte rutschen nach hinten, damit es einen Kurs zu sehen gibt. Dazu zwei Jahre Nächte und Schritte für den Rückblick */ spaet?: boolean } = {}): State {
  const day = dayKey(at), n = o.days ?? 44, s = defaults(day), start = o.startKg ?? 96, goal = o.goalKg ?? 78, slope = o.perDay ?? 0.085;
  s.ready = true;
  s.profile = { height: 181, birthYear: 1988, male: true, startKg: start, startDay: addDays(day, -n), goalKg: goal };
  s.plan = { ...s.plan, eatFrom: '12:00', eatTo: '19:00', snack: '15:30', dinner: '18:30', screensOff: '23:45', wake: { now: '09:00', goal: '07:30', step: 30, need: 3, since: addDays(day, -2) }, kcal: o.kcal ? 2200 : null };
  s.modules = { waage: true, essen: o.kcal ? 'kcal' : 'zeit', schlaf: true, training: true };
  const iso = (d: string, t: string, add = 0) => new Date(atDay(d, t).getTime() + add * 60_000).toISOString();
  // In den Jahren davor rutschte es um dieselbe Zeit auch nach hinten und kam nach ein paar Wochen zurück.
  if (o.spaet) for (let i = 2 * 364 + 90; i > n; i--) {
    const d = addDays(day, -i), davor = i % 364, danach = davor ? 364 - davor : 0, v = davor <= 14 ? 150 : danach < 60 ? Math.round(150 * Math.min(1, Math.max(0, 1 - (danach - 8) / 38))) : 0;
    s.sleep.push({ bed: iso(addDays(d, -1), '00:30', Math.round(wob(i * 2) * 70) + v), wake: iso(d, '07:50', Math.round(wob(i * 5) * 45) + v + (weekday(d) % 6 === 0 ? 50 : 0)), min: Math.round(425 - wob(i * 2) * 60 + wob(i * 3) * 45), src: 'health' }); s.steps[d] = Math.round(7900 + wob(i * 7) * 4200);
  }
  for (let i = n; i >= 0; i--) {
    const v = o.spaet && i < 12 ? 150 : 0, d = addDays(day, -i), when = new Date(iso(d, '09:10', Math.round(wob(i) * 25) + v));
    if (when > at) continue;
    if (i % 5 !== 3) s.weights.push({ t: when.toISOString(), kg: Math.round((start - (n - i) * slope + wob(i * 3) * 0.7) * 20) / 20, src: 'waage', fat: 27 });
    s.marks[d] = { up: iso(d, '08:55', Math.round(wob(i) * 20) + v), ...(i ? { closed: iso(d, '20:00') } : {}) };
    s.steps[d] = Math.round(8200 + wob(i * 7) * 4200);
    s.sleep.push({ bed: iso(addDays(d, -1), '00:40', Math.round(wob(i * 2) * 70) + v), wake: iso(d, '08:20', Math.round(wob(i * 5) * 45) + v + (weekday(d) % 6 === 0 ? 50 : 0)), min: Math.round(430 - wob(i * 2) * 60 + wob(i * 3) * 45), src: 'health' });
    if (i) s.fasts.push({ start: iso(addDays(d, -1), '19:05', Math.round(wob(i) * 40)), end: iso(d, '12:10', Math.round(wob(i * 4) * 60) - (i % 6 === 2 ? 170 : 0)), goal: 16 });
    const eat = (t: string, name: string, kind: 'mahlzeit' | 'snack' | 'suess', kcal: number, prot: number) => { const w = iso(d, t, Math.round(wob(i + kcal) * 20)); if (new Date(w) <= at) s.meals.push({ id: `${d}${t}`, t: w, name, kind, kcal: Math.round(kcal + wob(i * kcal) * 90), prot }); };
    eat('12:20', 'Teller warm', 'mahlzeit', 820, 42); eat('15:30', 'Skyr mit Obst', 'snack', 220, 27); eat('18:35', 'Brot belegt', 'mahlzeit', 780, 34); eat('18:50', 'Kleine Süßigkeit', 'suess', 230, 3);
  }
  s.sleep = s.sleep.filter((x) => new Date(x.wake) <= at);
  if (s.marks[day]?.up && new Date(s.marks[day]!.up!) > at) delete s.marks[day];
  const last = s.meals[s.meals.length - 1];
  if (o.fasting ?? true) if (last) s.fasts.push({ start: last.t, goal: 16 });
  s.notes = [{ id: 'n1', t: iso(day, '09:30'), text: 'Rad aufpumpen', kind: 'aufgabe' }, { id: 'n2', t: iso(addDays(day, -1), '23:20'), text: 'Kellerregal ausmessen', kind: 'aufgabe', done: iso(day, '09:40') }, { id: 'n3', t: iso(addDays(day, -1), '22:10'), text: 'Trotz Regen draußen gewesen', kind: 'gut' }];
  return s;
}
