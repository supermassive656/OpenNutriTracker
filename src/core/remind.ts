// Welche Erinnerungen in den nächsten Tagen kommen. Reine Rechnung, damit testbar.
import type { Reminders, State } from './state';
import { MIN, addDays, atDay, clock, dayKey, dayWord, fmtDur, weekday } from './time';
import { sunElevation } from './sun';
import { endOf, firstMeal, fits, fmtGoal, lastCall, running } from './fast';
import { angebot, freieNacht, freierTag, meistAuf } from './schritt';
import { fragt, fragtEssen, meldetLicht } from './kurs';

/** `go`: was sich öffnet, wenn man die Mitteilung antippt. */
export type Go = 'fasten' | 'essen' | 'snack' | 'abend' | 'licht' | 'waage' | 'heute';
/** `g`: Größe des kleinen Schritts, den man gleich in der Mitteilung abhaken kann. */
export interface Reminder { id: number; at: Date; title: string; body: string; go?: Go; g?: number }

const TYPES = ['wake', 'window', 'fast', 'snack', 'dinner', 'screens', 'training', 'start', 'licht', 'wieder'] as const; // die Reihenfolge steckt in den Nummern der Mitteilungen
type Type = (typeof TYPES)[number];
const schalter = (t: Type): keyof Reminders => (t === 'licht' || t === 'wieder' ? 'schritte' : t);

// Funkstille: Wer die App ein paar Tage nicht öffnet, bekommt drei Anfänge angeboten, jedes Mal einen anderen, dann ist Ruhe.
// Beim nächsten Öffnen wird alles neu geplant, diese Nachrichten sieht also nur, wer wirklich weg war.
const STILLE = [[2, 'Nur draufstellen', '30 Sekunden. Die Zahl ist egal.', 'waage'], [4, 'Rollo hoch', '10 Sekunden. Mehr ist heute nicht.', 'licht'], [7, 'Eine kleine Sache?', 'Such dir eine aus, sonst nichts.', 'heute']] as const;

/** Der erste Moment ab t, in dem es draußen hell ist, wenn das am selben Tag noch kommt. */
const hellAb = (t: number) => { for (let i = 0; i < 40; i++) { const x = t + i * 10 * MIN; if (sunElevation(new Date(x)) > -1) return x; } return null; };

const Tag = (s: string) => s[0]!.toUpperCase() + s.slice(1);

// Android zeigt zugeklappt rund 30 Zeichen Titel und 36 Zeichen Text. Die Uhrzeit muss da hineinpassen.
export function remindersFor(s: State, now: Date, days = 4): Reminder[] {
  const out: Reminder[] = [], today = dayKey(now), r = s.reminders, p = s.plan;
  const id = (day: string, t: Type, i = 0) => (Math.floor(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8)) / 86_400_000) % 10_000) * 100 + TYPES.indexOf(t) * 10 + i;
  const add = (day: string, t: Type, at: Date, title: string, body: string, go?: Go, i = 0, g?: number) => {
    if (r[schalter(t)] && at.getTime() > now.getTime() + 30_000) out.push({ id: id(day, t, i), at, title, body, ...(go ? { go } : {}), ...(g != null ? { g } : {}) });
  };
  const before = (d: Date, min: number) => new Date(d.getTime() - min * MIN);
  // Der Kurs entscheidet mit: Was gerade ruht, meldet sich nicht.
  const k = s.kurs, wieder = k?.id === 'wieder', eat = s.modules.essen !== 'aus', frage = eat && fragtEssen(s), punkt = (t: string) => t.replace(/\.$/, ''), f = running(s), full = f && endOf(new Date(f.start), f.goal);

  for (let i = 0; i < days; i++) {
    const day = addDays(today, i), m = s.marks[day] ?? {};
    if (freierTag(s, day)) continue;
    const ate = (from: Date) => s.meals.some((x) => Date.parse(x.t) >= from.getTime() && dayKey(x.t) === day);
    const ohne = wieder || k?.id === 'schlaf' || freieNacht(s, addDays(day, -1));
    if (s.modules.schlaf && !m.up && !ohne) add(day, 'wake', atDay(day, p.wake.now), 'Füße auf den Boden', `Ziel ${p.wake.now}.${!k || fragt(s, 'licht') ? ' Dann Rollo hoch.' : ''}`);
    if (meldetLicht(s) && !m.out && !ohne && !STILLE.some(([n]) => n === i)) {
      const x = angebot(s, day, 'licht'), auf = Math.max(atDay(day, p.wake.now).getTime(), m.up ? Date.parse(m.up) : 0), hell = hellAb(auf + 25 * MIN);
      if (x && !x.mehr && hell && hell <= auf + 180 * MIN) add(day, 'licht', new Date(hell), punkt(x.titel), x.g ? punkt(x.text.split('. ')[0]!) + '.' : x.titel === 'Rollo hoch.' ? '10 Sekunden. Mehr muss nicht.' : x.text, 'licht', 0, x.g);
    }
    const w = wieder && !s.weights.some((q) => dayKey(q.t) === day) && angebot(s, day, 'waage');
    if (w) add(day, 'wieder', new Date(atDay(day, '05:00').getTime() + ((meistAuf(s, today) ?? 450) + 10) * MIN), punkt(w.titel), '30 Sekunden. Der Rest wartet.', 'waage');
    if (frage && !ate(atDay(day, '05:00'))) add(day, 'window', atDay(day, p.eatFrom), `Essen ab ${p.eatFrom}`, 'Ein Teller, dann satt.', 'essen');
    if (frage && !ate(before(atDay(day, p.snack), 90))) {
      const sweet = p.sweetDays.includes(weekday(day));
      add(day, 'snack', atDay(day, p.snack), 'Snack', sweet ? 'Süß-Tag: Eine kleine Packung ist drin.' : 'Skyr oder Jerky.', 'snack');
    }
    if (frage && !ate(before(atDay(day, p.dinner), 75))) add(day, 'dinner', before(atDay(day, p.dinner), 15), 'Abendessen', r.start ? `Küche zu um ${p.eatTo}, ${fmtDur(p.fastGoal * 60)} bis ${clock(endOf(atDay(day, p.eatTo), p.fastGoal))}.` : `Küche zu um ${p.eatTo}.`, 'abend');
    if (eat && !wieder && !freieNacht(s, day)) {
      // Einmal am Abend, wenn noch nichts läuft: Das ist der Moment, ab dem es genau bis zum ersten Essen reicht.
      const at = lastCall(p, day), end = endOf(at, p.fastGoal);
      if (!full || full < at) add(day, 'start', at, `Jetzt fasten? Fertig um ${clock(end)}`, `${Tag(dayWord(end, at))}: ${fits(p, at, p.fastGoal)}`, 'fasten');
    }
    if (s.modules.training && (!k || k.id === 'laeuft' || k.id === 'gehen')) s.exercises.forEach((e, n) => {
      const done = s.training.some((x) => x.id === e.id && dayKey(x.t) === day);
      if (e.days.includes(weekday(day)) && !done) add(day, 'training', atDay(day, e.at), e.name, `${e.min} Minuten.`, undefined, n % 10);
    });
    if (s.modules.schlaf && !m.off && !freieNacht(s, day) && (!k || fragt(s, 'schirm'))) add(day, 'screens', before(atDay(day, p.screensOff), 15), 'Noch 15 Minuten', `Bildschirm aus um ${p.screensOff}, Wecker ${p.wake.now}.`);
  }
  if (k && !wieder) STILLE.forEach(([i, title, body, go]) => {
    if (go === 'waage' && !s.modules.waage) return;
    const day = addDays(today, i); add(day, 'wieder', new Date(atDay(day, '05:00').getTime() + Math.min(13 * 60, (meistAuf(s, today) ?? 450) + 20) * MIN), title, body, go, 1);
  });
  if (f && full) {
    const early = full < atDay(dayKey(full), p.eatFrom);
    add(dayKey(full), 'fast', full, `${fmtGoal(f.goal)} sind voll`, early ? `${firstMeal(p.eatFrom)} ist ab ${p.eatFrom}.` : `Gefastet seit ${clock(f.start)}.`, 'fasten');
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}
