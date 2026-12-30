// Was ist jetzt dran? Immer genau eine Sache.
import type { Exercise, Meal, Plan, State } from './state';
import { addDays, atDay, clock, dayKey, fmtDur, fmtHm, hm, minOfDay, weekday, MIN } from './time';
import { endOf, fastState, firstMeal, fits, guessStart, when } from './fast';
import { wokeAt } from './sleep';
import { weekDue } from './week';

export type StepId =
  | 'nacht' | 'auf' | 'waage' | 'raus' | 'warten' | 'essen' | 'snack' | 'abend'
  | 'fasten' | 'fertig' | 'woche' | 'training' | 'schirm' | 'frei';

export interface Step {
  id: StepId;
  key: string;            // zum Überspringen, eindeutig je Tag
  title: string;
  sub: string;
  cta?: string;
  alt?: string;           // zweite, leisere Aktion
  skip?: boolean;         // "Heute nicht" anbieten
  exercise?: Exercise;
  next?: { at: string; what: string };
  woke?: string;          // von der Uhr gemessen
}

const wakeTol = 20; // Minuten Kulanz

/** Hat die Person ihr Aufstehziel oft genug geschafft, rückt es eine Stufe vor. */
export function advanceWake(plan: Plan, marks: State['marks'], today: string): Plan {
  const w = plan.wake, now = hm(w.now), goal = hm(w.goal);
  if (Number.isNaN(now) || Number.isNaN(goal) || now <= goal) return plan;
  let hits = 0;
  for (let i = 0; i < 21 && hits < w.need; i++) {
    const day = addDays(today, -i);
    if (day < w.since) break;
    const up = marks[day]?.up;
    if (!up) continue; // Lücken zählen nicht gegen einen
    if (minOfDay(up) <= minOfDay(atDay(day, now)) + wakeTol) hits++; else break;
  }
  if (hits < w.need) return plan;
  return { ...plan, wake: { ...w, now: fmtHm(Math.max(goal, now - w.step)), since: addDays(today, 1) } };
}

/** Wie oft in Folge geschafft, für die Anzeige. */
export function wakeHits(plan: Plan, marks: State['marks'], today: string): number {
  let hits = 0;
  for (let i = 0; i < 21; i++) {
    const day = addDays(today, -i);
    if (day < plan.wake.since) break;
    const up = marks[day]?.up;
    if (!up) continue;
    if (minOfDay(up) <= minOfDay(atDay(day, plan.wake.now)) + wakeTol) hits++; else break;
  }
  return Math.min(hits, plan.wake.need);
}

/** Zeit fürs Bett: Ziel ist Aufstehzeit minus acht Stunden, frühestens der eigene Bildschirm-Schluss. */
export function screensOffAt(plan: Plan, day: string): Date {
  return atDay(day, plan.screensOff);
}

const mealsOf = (s: State, day: string): Meal[] => s.meals.filter((m) => dayKey(m.t) === day);

export function fixedPoints(s: State, day: string): { at: Date; what: string }[] {
  const p = s.plan, out: { at: Date; what: string }[] = [];
  if (s.modules.schlaf) out.push({ at: atDay(day, p.wake.now), what: 'Aufstehen' });
  out.push({ at: atDay(day, p.eatFrom), what: 'Essen ab' });
  if (s.modules.essen !== 'aus') {
    out.push({ at: atDay(day, p.snack), what: 'Snack' }, { at: atDay(day, p.dinner), what: 'Abendessen' });
  }
  out.push({ at: atDay(day, p.eatTo), what: 'Küche zu' });
  if (s.modules.training) for (const e of s.exercises) if (e.days.includes(weekday(day))) out.push({ at: atDay(day, e.at), what: e.name });
  if (s.modules.schlaf) out.push({ at: screensOffAt(p, day), what: 'Bildschirm aus' });
  return out.filter((x) => !Number.isNaN(x.at.getTime())).sort((a, b) => a.at.getTime() - b.at.getTime());
}

export function nextStep(s: State, now: Date): Step {
  const day = dayKey(now), marks = s.marks[day] ?? {}, p = s.plan;
  const skipped = (k: string) => !!marks.skip?.includes(k);
  const T = (t: string) => atDay(day, t).getTime();
  const t = now.getTime();
  const meals = mealsOf(s, day);
  // Wer nur den Timer bedient und nichts einträgt, hat mit dem Ende des Fastens auch gegessen.
  const ate = meals.length > 0 || s.fasts.some((f) => f.end && dayKey(f.end) === day && Date.parse(f.end) <= t);
  const fast = fastState(s, now);
  const points = fixedPoints(s, day);
  const upcoming = points.find((x) => x.at.getTime() > t);
  const next = upcoming && { at: clock(upcoming.at), what: upcoming.what };
  const mk = (x: Omit<Step, 'key' | 'next'> & { key?: string }): Step => ({ next, ...x, key: x.key ?? x.id });

  // --- Nacht -------------------------------------------------------------
  const off = screensOffAt(p, day).getTime();
  const wakeAt = T(p.wake.now);
  // Früh am Morgen, lange vor dem Aufstehziel: Es ist noch Nacht, aber wer auf ist, darf auf sein.
  const early = !marks.up && t < wakeAt - 90 * MIN && now.getHours() >= 5 && now.getHours() < 8;
  if (s.modules.schlaf && (t >= off || early)) {
    const target = t >= off ? atDay(addDays(day, 1), p.wake.now) : new Date(wakeAt);
    return {
      id: 'nacht', key: 'nacht', title: 'Bildschirm aus.',
      sub: `Wecker auf ${clock(target)}. Alles andere hat Zeit bis dahin.`,
      cta: 'Wecker stellen', alt: early ? 'Ich bin auf' : 'Kopf leeren',
    };
  }

  // --- Morgen ------------------------------------------------------------
  if (s.modules.schlaf && !marks.up && !ate && !skipped('auf') && t < wakeAt + 6 * 60 * MIN) {
    const woke = wokeAt(s.sleep, day), seen = woke && Date.parse(woke) < t - 10 * MIN ? woke : undefined;
    return mk({ id: 'auf', title: 'Aufstehen', sub: t < wakeAt ? `Ziel ist ${p.wake.now}. Früher ist auch gut.` : `Ziel war ${p.wake.now}. Zählt trotzdem.`, cta: 'Ich bin auf', woke: seen, alt: seen && `Auf seit ${clock(seen)}` });
  }
  const weighed = s.weights.some((w) => dayKey(w.t) === day);
  if (s.modules.waage && !weighed && !ate && !skipped('waage') && t < T(p.eatFrom) + 120 * MIN) {
    return mk({ id: 'waage', title: 'Auf die Waage', sub: 'Nach der Toilette, vor dem Trinken.', cta: 'Wiegen', skip: true });
  }
  if (s.modules.schlaf && !marks.out && !skipped('raus') && marks.up && t < Date.parse(marks.up) + 5 * 60 * MIN && now.getHours() < 17) {
    return mk({ id: 'raus', title: 'Raus ans Licht', sub: '20 Minuten reichen. Das stellt die innere Uhr.', cta: 'Los', alt: 'War schon', skip: true });
  }

  // --- Essen -------------------------------------------------------------
  const track = s.modules.essen !== 'aus';
  const from = T(p.eatFrom), to = T(p.eatTo), snack = T(p.snack), dinner = T(p.dinner);
  const sweet = p.sweetDays.includes(weekday(day));
  const lateMeal = meals.some((m) => Date.parse(m.t) >= dinner - 90 * MIN && m.kind === 'mahlzeit');
  const hadSnack = meals.some((m) => m.kind !== 'mahlzeit' && Date.parse(m.t) >= snack - 90 * MIN);

  if (track && t >= from && t < to) {
    if (!ate && t < snack && !skipped('essen')) {
      return mk({ id: 'essen', title: 'Mittagessen', sub: fast.on ? `Beendet dein Fasten nach ${fmtDur(fast.min)}.` : 'Ein Teller, dann satt.', cta: 'Eintragen', skip: true });
    }
    if (t >= dinner - 45 * MIN && !lateMeal && !skipped('abend')) {
      return mk({ id: 'abend', title: 'Abendessen', sub: `Küche zu um ${p.eatTo}, in ${fmtDur((to - t) / MIN)}.`, cta: 'Eintragen', skip: true });
    }
    if (t >= snack - 15 * MIN && t < snack + 90 * MIN && !hadSnack && !skipped('snack')) {
      return mk({ id: 'snack', title: 'Snack', sub: sweet ? 'Süß-Tag: Eine kleine Packung ist drin.' : 'Skyr oder Jerky. Danach ist bis abends Ruhe.', cta: 'Eintragen', skip: true });
    }
  }

  // --- Abend -------------------------------------------------------------
  const start = guessStart(s, now);
  if (!fast.on && (track || ate) && (t >= to || (ate && lateMeal)) && !skipped('fasten')) {
    return mk({ id: 'fasten', title: 'Fasten starten', sub: `${start < now ? `Seit ${clock(start)} gerechnet` : 'Fängst du jetzt an,'} bist du ${when(endOf(start, p.fastGoal), now)} fertig. ${fits(p, start, p.fastGoal)}`, cta: 'Start', alt: 'Ich esse noch was' });
  }
  if (s.modules.essen === 'kcal' && meals.length > 0 && !marks.closed && fast.on && t >= to && !skipped('fertig')) {
    return mk({ id: 'fertig', title: 'War das alles?', sub: 'Nur vollständige Tage zählen für deinen Verbrauch.', cta: 'Ja, alles', alt: 'Fehlt noch was' });
  }
  // In der letzten Stunde geht Schlafen vor allem anderen.
  if (s.modules.schlaf && t >= off - 60 * MIN) {
    return mk({ id: 'schirm', title: `Noch ${fmtDur((off - t) / MIN)}`, sub: `Um ${p.screensOff} ist der Bildschirm aus.`, cta: 'Wecker stellen', alt: 'Kopf leeren' });
  }
  if (weekDue(s, now) && !skipped('woche')) {
    return mk({ id: 'woche', title: 'Wochenblick', sub: 'Eine Minute: Wie lief es, und was ist der eine Schritt?', cta: 'Ansehen', skip: true });
  }
  if (s.modules.training) {
    const done = new Set(s.training.filter((x) => dayKey(x.t) === day).map((x) => x.id));
    const due = s.exercises.filter((e) => e.days.includes(weekday(day)) && !done.has(e.id) && !skipped(e.id) && t >= T(e.at) - 30 * MIN);
    if (due[0]) return mk({ id: 'training', key: due[0].id, title: due[0].name, sub: `${due[0].min} Minuten.${due[0].how ? ' ' + due[0].how + '.' : ''}`, cta: 'Start', skip: true, exercise: due[0] });
  }
  if (t < from && !ate) {
    return mk({ id: 'warten', title: fast.on ? 'Fasten läuft' : `Essen ab ${p.eatFrom}`, sub: fast.on ? (fast.done ? `Fertig seit ${clock(fast.goalAt)}. ${firstMeal(p.eatFrom)} ist ab ${p.eatFrom}.` : `Fertig um ${clock(fast.goalAt)}, noch ${fmtDur(fast.goalMin - fast.min)}.`) : `In ${fmtDur((from - t) / MIN)}.`, cta: fast.on ? undefined : 'Fasten nachtragen' });
  }
  return mk({ id: 'frei', title: 'Nichts offen.', sub: next ? `Als Nächstes: ${next.at} ${next.what}` : 'Der Rest des Tages gehört dir.' });
}
