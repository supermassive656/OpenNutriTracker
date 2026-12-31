// Alles, was die App weiß. Eine Datei, ein Objekt, auf dem Handy.
// Persönliche Werte stehen nie im Quelltext, nur hier zur Laufzeit.

export type WeightSrc = 'waage' | 'hand' | 'health' | 'import';
export interface Weight { t: string; kg: number; src: WeightSrc; fat?: number; ohm?: number; hr?: number }

export type MealKind = 'mahlzeit' | 'snack' | 'suess';
export interface Meal { id: string; t: string; name: string; kind: MealKind; kcal?: number; prot?: number; photo?: string }
export interface Food { id: string; name: string; kcal: number; prot?: number; kind: MealKind; n?: number }

export type SleepSrc = 'garmin' | 'health' | 'hand' | 'import';
export interface Sleep { bed: string; wake: string; min: number; src: SleepSrc }

export interface Fast { start: string; end?: string; goal: number }

export interface Marks {
  up?: string;       // aufgestanden um
  out?: string;      // draußen gewesen
  closed?: string;   // "das war alles" beim Essen
  off?: string;      // Bildschirm aus
  week?: string;     // Wochenblick gemacht
  skip?: string[];   // heute bewusst ausgelassene Schritte
  frei?: boolean;    // dieser Tag und seine Nacht zählen nicht
}

// --- Kleine Schritte, Nutzung, Kurs ------------------------------------
export type Art = 'auf' | 'waage' | 'licht' | 'foto' | 'kueche' | 'schirm' | 'gehen';
/** Ein kleiner Schritt an einem Tag. Zeiten in Minuten ab 5 Uhr. z: zuerst gezeigt, g: angebotene Größe, k: selbst kleiner gewählt, n: gemachte Größe (-1: keine), r und t: Antwort und wann. */
export interface Probe { z: number; g: number; k?: number; n: number; r?: 'ja' | 'reicht' | 'nein'; t?: number }
/** Was an einem Tag in der App passiert ist. auf: wann geöffnet, wo: welche Seiten wie oft, s: die kleinen Schritte. */
export interface Spur { auf?: number[]; wo?: Record<string, number>; s?: Partial<Record<Art, Probe>> }

export type KursId = 'wieder' | 'schlaf' | 'rhythmus' | 'kueche' | 'gehen' | 'steht' | 'laeuft';
export type Ausgang = 'geschafft' | 'wirkt' | 'half-nicht' | 'kam-nicht-an' | 'dringender' | 'stumm' | 'selbst';
export interface KursLog { id: KursId; hebel: string; von: string; bis: string; vorher: number | null; nachher: number | null; warum: Ausgang }
/** Woran gerade gearbeitet wird: ein Engpass, ein Hebel. */
export interface Kurs {
  id: KursId;
  hebel: string;
  seit: string;            // Tag, seit dem dieser Kurs gilt
  ab: string;              // Tag, seit dem dieser Hebel gilt
  vorher: number | null;   // Messwert, als der Hebel anfing
  neu?: boolean;           // noch nicht angesehen
  selbst?: boolean;        // von Hand gewählt
  davor?: Pick<Kurs, 'id' | 'hebel' | 'seit' | 'ab' | 'vorher' | 'selbst'>; // was nach "Wieder rein" weitergeht
  log: KursLog[];
}

export type NoteKind = 'notiz' | 'aufgabe' | 'gut' | 'wunsch';
export interface Note { id: string; t: string; text: string; kind: NoteKind; done?: string }

export interface Training { t: string; id: string; sec: number }

export interface WakePlan {
  now: string;    // aktuelles Ziel, z. B. "10:30"
  goal: string;   // wohin es gehen soll
  step: number;   // Minuten je Stufe
  need: number;   // so oft geschafft, dann eine Stufe früher
  since: string;  // Tag der letzten Änderung
  from?: string;  // wo die Leiter anfing
}

export interface Plan {
  eatFrom: string; eatTo: string; snack: string; dinner: string;
  fastGoal: number;          // Stunden
  sweetDays: number[];
  screensOff: string;
  schirm?: { ziel: string; seit: string }; // wohin der Bildschirm-Schluss soll und seit wann der jetzige gilt
  wake: WakePlan;
  kcal: number | null;      // Tagesziel, null = keins
  pace: number;             // kg pro Woche
  burnPrior: number | null; // bekannter Verbrauch, z. B. aus der Uhr
}

export interface Modules { waage: boolean; essen: 'aus' | 'zeit' | 'kcal'; schlaf: boolean; training: boolean }

export interface Exercise { id: string; name: string; min: number; days: number[]; at: string; kind: 'big3' | 'timer'; how?: string }

export interface Profile { height: number; birthYear: number; male: boolean; startKg: number; startDay: string; goalKg: number; restart?: boolean }

export interface ScaleCfg { mac?: string; cak?: string; c1?: string; c2?: string; last?: string }

export interface Reminders { wake: boolean; window: boolean; fast: boolean; snack: boolean; dinner: boolean; screens: boolean; training: boolean; start: boolean; schritte: boolean }

export interface State {
  v: 1;
  ready: boolean;
  profile: Profile;
  plan: Plan;
  modules: Modules;
  weights: Weight[];
  meals: Meal[];
  foods: Food[];
  fasts: Fast[];             // höchstens der letzte ist offen
  sleep: Sleep[];
  marks: Record<string, Marks>;
  steps: Record<string, number>;
  exercises: Exercise[];
  training: Training[];
  notes: Note[];
  scale: ScaleCfg;
  diag?: { at: string; ok: boolean; lines: string[] }; // letzter Ablauf an der Waage, ohne Schlüssel
  reminders: Reminders;
  health: { on: boolean; last?: string; ignore?: string[]; uhr?: boolean }; // ignore: dort gelesen, hier gelöscht. uhr: Schritte sind schon auf die Uhr umgestellt
  sync: { repo: string; token?: string; branch?: string; last?: string; seen: string[]; took?: string[]; error?: string };
  focus?: { text: string; since: string; done?: string }; // der eine Schritt für diese Woche
  theme: 'auto' | 'hell' | 'dunkel';
  exported?: string;
  muster: { seen: string[]; charts: ChartPick[] }; // schon gezeigte Muster, gemerkte Charts
  kurs?: Kurs;
  spur: Record<string, Spur>;
  nutzung: boolean;          // mitschreiben, wann die App offen ist und welche Seiten
}
/** Ein selbst gebauter Chart: y je nach x. x ist eine Größe, 'datum' oder 'wochentag'. */
export interface ChartPick { y: string; x: string; lag: 0 | 1 }

const EVERY = [0, 1, 2, 3, 4, 5, 6];

export function defaults(today: string): State {
  return {
    v: 1,
    ready: false,
    profile: { height: 175, birthYear: 1990, male: true, startKg: 90, startDay: today, goalKg: 80 },
    plan: {
      eatFrom: '12:00', eatTo: '20:00', snack: '15:30', dinner: '18:30', fastGoal: 16,
      sweetDays: [3, 6], screensOff: '23:30',
      wake: { now: '08:00', goal: '07:30', step: 30, need: 3, since: today },
      kcal: null, pace: 0.5, burnPrior: null,
    },
    modules: { waage: true, essen: 'zeit', schlaf: true, training: false },
    weights: [], meals: [],
    foods: [
      { id: 'skyr', name: 'Skyr mit Obst', kcal: 220, prot: 27, kind: 'snack' },
      { id: 'jerky', name: 'Beef Jerky', kcal: 90, prot: 14, kind: 'snack' },
      { id: 'teller', name: 'Teller warm', kcal: 850, prot: 40, kind: 'mahlzeit' },
      { id: 'brot', name: 'Brot belegt', kcal: 450, prot: 20, kind: 'mahlzeit' },
      { id: 'suess', name: 'Kleine Süßigkeit', kcal: 230, prot: 3, kind: 'suess' },
    ],
    fasts: [], sleep: [], marks: {}, steps: {},
    exercises: [
      { id: 'big3', name: 'McGill Big 3', min: 10, days: EVERY, at: '20:30', kind: 'big3' },
      { id: 'kb', name: 'Kettlebell', min: 20, days: [1, 3], at: '20:30', kind: 'timer', how: 'Goblet Squat, Swing, Turkish Get-Up' },
    ],
    training: [], notes: [],
    scale: {},
    reminders: { wake: true, window: false, fast: true, snack: true, dinner: true, screens: true, training: false, start: true, schritte: true },
    health: { on: false },
    sync: { repo: '', seen: [] },
    theme: 'auto',
    muster: { seen: [], charts: [] },
    spur: {}, nutzung: true,
  };
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** Legt `over` über `base`: Objekte werden verschmolzen, Listen und Werte ersetzt. */
export function merge<T>(base: T, over: unknown): T {
  if (!isObj(base) || !isObj(over)) return (over === undefined ? base : over) as T;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(over)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    out[k] = isObj(out[k]) && isObj(v) ? merge(out[k], v) : v;
  }
  return out as T;
}

/** Macht aus einem gespeicherten Stand einen vollständigen, auch wenn Felder neu dazukamen. */
export function hydrate(raw: unknown, today: string): State {
  const s = merge(defaults(today), isObj(raw) ? raw : {});
  s.v = 1;
  s.weights = arr<Weight>(s.weights).filter((w) => isDate(w.t) && w.kg > 20 && w.kg < 400).sort(byT);
  s.meals = arr<Meal>(s.meals).filter((m) => isDate(m.t)).sort(byT);
  s.sleep = arr<Sleep>(s.sleep).filter((x) => isDate(x.bed) && isDate(x.wake) && x.min > 0)
    .sort((a, b) => a.wake.localeCompare(b.wake));
  s.notes = arr<Note>(s.notes).filter((n) => typeof n.text === 'string');
  s.training = arr<Training>(s.training).filter((x) => isDate(x.t)).sort(byT);
  s.foods = arr<Food>(s.foods);
  s.fasts = arr<Fast>(s.fasts).filter((f) => isDate(f.start) && (!f.end || isDate(f.end)))
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
    .filter((f, i, all) => f.end || i === all.length - 1);
  s.exercises = arr<Exercise>(s.exercises);
  s.muster = { seen: arr<string>(s.muster?.seen), charts: arr<ChartPick>(s.muster?.charts).filter((c) => typeof c.x === 'string' && typeof c.y === 'string') };
  s.spur = Object.fromEntries(Object.entries(isObj(s.spur) ? s.spur : {}).filter(([d, x]) => /^\d{4}-\d\d-\d\d$/.test(d) && isObj(x)).sort(([a], [b]) => a.localeCompare(b)).slice(-SPUR_TAGE));
  if (s.kurs && !(isObj(s.kurs) && typeof s.kurs.id === 'string' && typeof s.kurs.hebel === 'string' && isDate(s.kurs.seit) && isDate(s.kurs.ab))) delete s.kurs;
  if (s.kurs) s.kurs.log = arr<KursLog>(s.kurs.log).slice(-40);
  return s;
}
/** So viele Tage Nutzung bleiben gespeichert. */
export const SPUR_TAGE = 120;
const arr = <T>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);
const isDate = (x: unknown): x is string => typeof x === 'string' && !Number.isNaN(Date.parse(x));
const byT = (a: { t: string }, b: { t: string }) => Date.parse(a.t) - Date.parse(b.t);

let seq = 0;
export function uid(): string {
  seq = (seq + 1) % 46656;
  return Date.now().toString(36) + seq.toString(36).padStart(3, '0') + Math.floor(Math.random() * 1296).toString(36).padStart(2, '0');
}
