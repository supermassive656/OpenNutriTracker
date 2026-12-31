// Was ist jetzt dran? Immer genau eine Sache.
import type { Art, Exercise, Meal, Plan, State } from './state';
import { addDays, atDay, clock, dayKey, fmtDur, fmtHm, hm, minOfDay, weekday, MIN } from './time';
import { endOf, fastState, firstMeal, fits, guessStart, when } from './fast';
import { wokeAt } from './sleep';
import { weekDue } from './week';
import { sunElevation } from './sun';
import { angebot, freieNacht, freierTag } from './schritt';
import type { Angebot } from './schritt';
import { einladung, fragt, fragtEssen } from './kurs';

export type StepId =
  | 'nacht' | 'auf' | 'waage' | 'licht' | 'warten' | 'essen' | 'snack' | 'abend'
  | 'fasten' | 'fertig' | 'woche' | 'training' | 'schirm' | 'gehen' | 'foto' | 'frei';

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
  klein?: Angebot;        // ein kleiner Schritt mit Größe
  lad?: boolean;          // freiwillig, weil sonst nichts offen ist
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
  if (s.modules.essen !== 'aus' && fragtEssen(s)) { // was gerade ruht, steht auch nicht im Tag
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
  /** Ein kleiner Schritt: erst die Größe von heute, nach "Gemacht" höchstens eine mehr, die man auch lassen kann. */
  const klein = (id: StepId, k: Angebot, o: Partial<Step> = {}): Step => mk({ id, title: k.titel, sub: k.mehr ? `Wenn du magst: ${k.text}` : o.lad ? `Sonst ist nichts offen. ${k.text}` : k.text, cta: 'Gemacht', alt: k.mehr ? 'Reicht' : k.kleiner ? 'Kleiner' : undefined, skip: !k.mehr, klein: k, ...o });
  const biete = (a: Art, trotzdem = false) => (skipped(a) ? null : angebot(s, day, a, trotzdem)), frei = freierTag(s, day), wieder = s.kurs?.id === 'wieder';

  // --- Nacht -------------------------------------------------------------
  const off = screensOffAt(p, day).getTime();
  const wakeAt = T(p.wake.now);
  // Früh am Morgen, lange vor dem Aufstehziel: Es ist noch Nacht, aber wer auf ist, darf auf sein.
  const early = !marks.up && t < wakeAt - 90 * MIN && now.getHours() >= 5 && now.getHours() < 8;
  if (s.modules.schlaf && (t >= off || early)) {
    const target = t >= off ? atDay(addDays(day, 1), p.wake.now) : new Date(wakeAt);
    if (t >= off && freieNacht(s, day)) return { id: 'nacht', key: 'nacht', title: 'Diese Nacht zählt nicht.', sub: frei ? 'Morgen geht es ohne Ziel weiter.' : 'Silvester. Morgen gibt es kein Ziel.', alt: 'Kopf leeren' };
    const k = t >= off && s.kurs && fragt(s, 'schirm') ? angebot(s, day, 'schirm') : null;
    // Ein Tipp erledigt beides: Handy weg und Wecker gestellt. Geht es nur um mehr Schlaf, bleibt der Wecker aus dem Spiel.
    if (k && !k.mehr && k.g === 0) return { id: 'nacht', key: 'nacht', title: k.titel, sub: s.kurs!.id === 'schlaf' ? k.text : `${k.text} Der Wecker auf ${clock(target)} wird dabei gestellt.`, cta: 'Gemacht', alt: 'Kopf leeren', klein: k };
    return {
      id: 'nacht', key: 'nacht', title: 'Bildschirm aus.',
      sub: `Wecker auf ${clock(target)}. Alles andere hat Zeit bis dahin.`,
      cta: 'Wecker stellen', alt: early ? 'Ich bin auf' : 'Kopf leeren',
    };
  }

  // --- Morgen ------------------------------------------------------------
  if (s.modules.schlaf && !wieder && !marks.up && !ate && !skipped('auf') && t < wakeAt + 6 * 60 * MIN) {
    const woke = wokeAt(s.sleep, day), seen = woke && Date.parse(woke) < t - 10 * MIN ? woke : undefined;
    const ohne = freieNacht(s, addDays(day, -1)) || s.kurs?.id === 'schlaf';
    return mk({ id: 'auf', title: 'Füße auf den Boden.', sub: ohne ? 'Heute ohne Ziel.' : t < wakeAt ? `Ziel ist ${p.wake.now}. Früher ist auch gut.` : `Ziel war ${p.wake.now}. Zählt trotzdem.`, cta: 'Ich bin auf', woke: seen, alt: seen && `Auf seit ${clock(seen)}` });
  }
  // Von Hand freigegeben: Die App fordert heute nichts mehr, alles bleibt bedienbar.
  if (frei) return mk({ id: 'frei', title: 'Heute zählt nicht.', sub: 'Nichts offen. Morgen geht es weiter.' });
  // Licht: Die kleinste Größe kommt noch vor der Waage, weil sie keine Kraft kostet. Nur solange es draußen hell ist.
  const hell = sunElevation(now) > -1;
  const licht = s.modules.schlaf && fragt(s, 'licht') && !marks.out && marks.up && t < Date.parse(marks.up) + 3 * 60 * MIN && hell && now.getHours() < 17 ? biete('licht') : null;
  if (licht && !licht.mehr && licht.g === 0) return klein('licht', licht);
  const weighed = s.weights.some((w) => dayKey(w.t) === day);
  if (s.modules.waage && !weighed && (wieder || (!ate && t < T(p.eatFrom) + 120 * MIN))) {
    const k = biete('waage', wieder);
    if (k) return klein('waage', k, { cta: 'Wiegen' });
  }
  if (licht) return klein('licht', licht);

  // Nach einer Pause zählt nur diese eine Sache.
  if (wieder) return mk({ id: 'frei', title: weighed || !s.modules.waage ? 'Das war alles.' : 'Dann morgen.', sub: 'Mehr will die App heute nicht.' });

  // --- Essen -------------------------------------------------------------
  const track = s.modules.essen !== 'aus', frage = track && fragtEssen(s);
  const from = T(p.eatFrom), to = T(p.eatTo), snack = T(p.snack), dinner = T(p.dinner);
  const sweet = p.sweetDays.includes(weekday(day));
  const lateMeal = meals.some((m) => Date.parse(m.t) >= dinner - 90 * MIN && m.kind === 'mahlzeit');
  const hadSnack = meals.some((m) => m.kind !== 'mahlzeit' && Date.parse(m.t) >= snack - 90 * MIN);

  if (fragt(s, 'foto') && s.kurs && track && t >= from - 30 * MIN && t < to && !meals.some((m) => m.photo)) { const k = biete('foto'); if (k) return klein('foto', k, { cta: 'Foto' }); }
  if (frage && t >= from && t < to) {
    if (!ate && t < snack && !skipped('essen')) {
      return mk({ id: 'essen', title: 'Mittagessen', sub: fast.on ? `Beendet dein Fasten nach ${fmtDur(fast.min)}.` : 'Ein Teller, dann satt.', cta: 'Eintragen', alt: 'Nur abhaken', skip: true });
    }
    if (t >= dinner - 45 * MIN && !lateMeal && !skipped('abend')) {
      return mk({ id: 'abend', title: 'Abendessen', sub: `Küche zu um ${p.eatTo}, in ${fmtDur((to - t) / MIN)}.`, cta: 'Eintragen', alt: 'Nur abhaken', skip: true });
    }
    if (t >= snack - 15 * MIN && t < snack + 90 * MIN && !hadSnack && !skipped('snack')) {
      return mk({ id: 'snack', title: 'Snack', sub: sweet ? 'Süß-Tag: Eine kleine Packung ist drin.' : 'Skyr oder Jerky. Danach ist bis abends Ruhe.', cta: 'Eintragen', skip: true });
    }
  }

  // --- Abend -------------------------------------------------------------
  const start = guessStart(s, now);
  if (!fast.on && (track || ate) && (t >= to || (ate && lateMeal)) && !skipped('fasten')) {
    const k = s.kurs && fragt(s, 'kueche') ? biete('kueche') : null;
    if (k) return klein('fasten', k, { alt: 'Ich esse noch was', skip: false });
    return mk({ id: 'fasten', title: 'Fasten starten', sub: `${start < now ? `Seit ${clock(start)} gerechnet` : 'Fängst du jetzt an,'} bist du ${when(endOf(start, p.fastGoal), now)} fertig. ${fits(p, start, p.fastGoal)}`, cta: 'Start', alt: 'Ich esse noch was' });
  }
  if (s.modules.essen === 'kcal' && meals.length > 0 && !marks.closed && fast.on && t >= to && !skipped('fertig')) {
    return mk({ id: 'fertig', title: 'War das alles?', sub: 'Nur vollständige Tage zählen für deinen Verbrauch.', cta: 'Ja, alles', alt: 'Fehlt noch was' });
  }
  // In der letzten Stunde geht Schlafen vor allem anderen.
  if (s.modules.schlaf && t >= off - 60 * MIN && !freieNacht(s, day)) {
    return mk({ id: 'schirm', title: `Noch ${fmtDur((off - t) / MIN)}`, sub: `Um ${p.screensOff} ist der Bildschirm aus.`, cta: 'Wecker stellen', alt: 'Kopf leeren' });
  }
  if (weekDue(s, now) && !skipped('woche')) {
    return mk({ id: 'woche', title: 'Wochenblick', sub: 'Eine Minute: Wie lief es, und was ist der eine Schritt?', cta: 'Ansehen', skip: true });
  }
  if (s.modules.training && (!s.kurs || s.kurs.id === 'laeuft' || s.kurs.id === 'gehen')) {
    const done = new Set(s.training.filter((x) => dayKey(x.t) === day).map((x) => x.id));
    const due = s.exercises.filter((e) => e.days.includes(weekday(day)) && !done.has(e.id) && !skipped(e.id) && t >= T(e.at) - 30 * MIN);
    if (due[0]) return mk({ id: 'training', key: due[0].id, title: due[0].name, sub: `${due[0].min} Minuten.${due[0].how ? ' ' + due[0].how + '.' : ''}`, cta: 'Start', skip: true, exercise: due[0] });
  }
  if (t < from && !ate) {
    return mk({ id: 'warten', title: fast.on ? 'Fasten läuft' : `Essen ab ${p.eatFrom}`, sub: fast.on ? (fast.done ? `Fertig seit ${clock(fast.goalAt)}. ${firstMeal(p.eatFrom)} ist ab ${p.eatFrom}.` : `Fertig um ${clock(fast.goalAt)}, noch ${fmtDur(fast.goalMin - fast.min)}.`) : `In ${fmtDur((from - t) / MIN)}.`, cta: fast.on ? undefined : 'Fasten nachtragen' });
  }
  if (s.kurs && fragt(s, 'gehen') && now.getHours() >= 13 && t < off - 120 * MIN) { const k = biete('gehen'); if (k) return klein('gehen', k); }
  // Sonst ist nichts offen: eine Sache, die gerade zu kurz kommt, ohne Druck.
  const lad = einladung(s, now, hell), k = lad && biete(lad);
  if (lad && k) return klein(lad as 'gehen' | 'foto', k, { lad: true, ...(lad === 'foto' ? { cta: 'Foto' } : {}) });
  return mk({ id: 'frei', title: 'Nichts offen.', sub: next ? `Als Nächstes: ${next.at} ${next.what}` : 'Der Rest des Tages gehört dir.' });
}
