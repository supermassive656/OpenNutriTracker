// Der Zustand der App und alles, was ihn verändert.
import { batch, computed, signal } from '@preact/signals';
import type { Art, Fast, KursId, Meal, NoteKind, Plan, Sleep, State, Training, Weight } from '../core/state';
import { defaults, hydrate, uid } from '../core/state';
import { MIN, addDays, clock, dateKey, dayKey, fmtDur, kg } from '../core/time';
import { WINDOWS, daily, fenster, house, trendAt, trendLine } from '../core/trend';
import { endFast, endOf, guessStart, running, startFast, when } from '../core/fast';
import { advanceWake } from '../core/plan';
import { fillUps, nights, sleepFromMarks } from '../core/sleep';
import { applyPatch, readPatch } from '../core/bridge';
import { addMeals, parseFddb } from '../core/fddb';
import type { Letter } from '../core/sync';
import { SyncError, check, letters as fetchLetters, push } from '../core/sync';
import { http } from '../native/http';
import { load, save, dropPhoto } from '../native/storage';
import { mergeHealth, pullHealth, writeWeight } from '../native/health';
import { notifyAllowed, reschedule } from '../native/notify';
import type { UpdateState } from '../native/updates';
import { VERSION, applyUpdate, checkUpdate } from '../native/updates';
import NEU from '../../NEU.md?raw';
import { Geraet, msg, native } from '../native/env';
import { fastState } from '../core/fast';
import { findAll } from '../core/muster';
import { antwort, benutzt, gezeigt } from '../core/schritt';
import { entscheide, pruefe, schirmLeiter, waehle } from '../core/kurs';
import { stimmung } from '../core/stimmung';
import { wetter } from '../core/wetter';
import type { Album } from '../native/bilder';
import { holeAlbum, ladeAlbum } from '../native/bilder';

// --- Zeit --------------------------------------------------------------
let shift = 0; // nur für die Vorschau: eine andere Uhrzeit vortäuschen
export const setClock = (iso: string) => { shift = Date.parse(iso) - Date.now(); tick(); };
export const nowDate = () => new Date(Date.now() + shift);
export const sec = signal(nowDate());                       // jede Sekunde, nur für den Timer
export const now = signal(nowDate());                       // jede Minute
export const today = computed(() => dayKey(now.value));
export function tick() {
  const d = nowDate(); sec.value = d;
  if (Math.floor(d.getTime() / MIN) !== Math.floor(now.value.getTime() / MIN)) { const alt = today.value; now.value = d; void doInbox(5 * MIN); if (today.value !== alt) kursPruefen(); }
}

// --- Oberfläche --------------------------------------------------------
export type Tab = 'heute' | 'gewicht' | 'essen' | 'schlaf' | 'mehr';
export type SheetName = 'wiegen' | 'hand' | 'essen' | 'fasten' | 'notiz' | 'training' | 'schlaf' | 'plan' | 'erinnern' | 'claude' | 'waage' | 'laden' | 'module' | 'wer' | 'ueber' | 'fddb' | 'health' | 'uebungen' | 'woche' | 'muster' | 'bild' | 'kurs';
export interface SheetOpen { name: SheetName; arg?: unknown }
export const tab = signal<Tab>('heute');
export interface Toast { text: string; undo?: () => void; id: number }
export const toast = signal<Toast | null>(null);
export const sheet = signal<SheetOpen | null>(null);
export const open = (name: SheetName, arg?: unknown) => { toast.value = null; sheet.value = { name, arg }; benutze(name); };
export const close = () => { sheet.value = null; };

let toastN = 0, toastT: ReturnType<typeof setTimeout> | undefined;
export function say(text: string, undo?: () => void) {
  clearTimeout(toastT);
  toast.value = { text, undo, id: ++toastN };
  toastT = setTimeout(() => { toast.value = null; }, undo ? 7000 : 4000);
}

// --- Zustand -----------------------------------------------------------
export const state = signal<State>(defaults(today.value));
export const loaded = signal(false);
export const letters = signal<Letter[]>([]);
export const updateInfo = signal<UpdateState>({ kind: 'aktuell' });
export const flash = signal<{ from: number; to: number } | null>(null); // frisch angegangene Fenster

let saveT: ReturnType<typeof setTimeout> | undefined, syncT: ReturnType<typeof setTimeout> | undefined, planT: ReturnType<typeof setTimeout> | undefined;

function flush() { clearTimeout(saveT); saveT = undefined; if (__DEMO__) return Promise.resolve(); return save(state.value).catch((e) => say(`Speichern hat nicht geklappt: ${msg(e)}`)); }

export function set(fn: (s: State) => State, o: { quiet?: boolean } = {}) {
  const next = fn(state.value);
  if (next === state.value) return;
  state.value = next;
  clearTimeout(saveT); saveT = setTimeout(flush, 250);
  clearTimeout(planT); planT = setTimeout(afterwards, 900);
  if (!o.quiet && next.sync.token) { clearTimeout(syncT); syncT = setTimeout(() => void doSync(), 90_000); }
}
/** Ändert und bietet das Zurücknehmen an. */
function setUndo(fn: (s: State) => State, text: string) {
  const before = state.value; set(fn);
  say(text, () => { set(() => before); toast.value = null; });
}

function afterwards() {
  void reschedule(state.value, nowDate()).catch(() => undefined);
  void widget().catch(() => undefined);
}
async function widget() {
  if (!native) return;
  const s = state.value, f = running(s), n = nowDate(), e = fastState(s, n), t = trend.value;
  await Geraet.widget({
    fastet: !!f, start: f ? Date.parse(f.start) : 0, ziel: f?.goal ?? s.plan.fastGoal,
    zeile: e.on ? '' : n < e.from ? `Essen ab ${clock(e.from)}` : `Küche zu ${clock(e.until)}`,
    gewicht: e.on ? `um ${clock(e.goalAt)}` : t ? `${kg(t.kg)} kg` : '', // beim Fasten steht hier die Endzeit
  });
}

// --- Abgeleitetes ------------------------------------------------------
export const points = computed(() => daily(state.value.weights));
export const trend = computed(() => trendAt(today.value, points.value));
export const line = computed(() => trendLine(points.value, today.value));
/** Bester Stand seit Beginn, für das Nachglühen der Fenster. */
const low = computed(() => { const from = state.value.profile.startDay; return line.value.filter((p) => p.day >= from).reduce<number | null>((a, p) => (a == null || p.kg < a ? p.kg : a), null); });
export const haus = computed(() => { const p = state.value.profile; return house(p.startKg, p.goalKg, trend.value?.kg ?? null, low.value); });
/** Das Foto fürs Haus, falls Bilder da sind. Ohne Bilder oder ohne WebGL bleibt das gezeichnete Haus. */
export const album = signal<Album | null>(null);
export const albumFehler = (e: unknown) => { console.warn('Foto:', msg(e)); album.value = null; };
/** Fenster und Gramm je Fenster, im Foto wie im gezeichneten Haus. */
export const licht = computed(() => {
  const p = state.value.profile, h = haus.value, a = album.value;
  return a ? fenster(p.startKg, p.goalKg, trend.value?.kg ?? null, low.value, a.paket.fenster.length) : { n: h.floors * WINDOWS, per: h.perWindow, an: h.lit, beste: h.best };
});
/** Licht und Wetter im Foto für diese Minute. `hell`: Darauf ist dunkle Schrift besser lesbar. */
export const bildlicht = computed(() => {
  if (!album.value) return null;
  const st = stimmung(album.value.paket, now.value, wetter(state.value, now.value)); return { st, hell: st.hell };
});
export const marks = computed(() => state.value.marks[today.value] ?? {});
/** Die Muster-Suche. Rechnet nur neu, wenn sich die Daten geändert haben, nicht bei jedem Tipp und nicht bei jedem Öffnen.
 *  Der Abgleich legt die Listen jedes Mal neu an, deshalb zählt der Inhalt. Die Schritte von heute sind egal, der laufende Tag zählt in der Suche nicht. */
let mKey: unknown[] = [], mText = '', mVal: ReturnType<typeof findAll> | null = null;
export const muster = computed(() => {
  const s = state.value, day = today.value, k = [s.sleep, s.steps, s.meals, s.fasts, s.weights, s.marks, s.training, day];
  if (!mVal || k.some((x, i) => x !== mKey[i])) {
    const text = JSON.stringify([{ ...s.steps, [day]: 0 }, ...k.filter((x) => x !== s.steps)]); mKey = k;
    if (!mVal || text !== mText) { mText = text; mVal = findAll(s, day); }
  }
  return mVal;
});
export const seenMuster = (ids: string[]) => set((s) => { const neu = ids.filter((i) => !s.muster.seen.includes(i)); return neu.length ? { ...s, muster: { ...s.muster, seen: [...s.muster.seen, ...neu] } } : s; });
export const setCharts = (charts: State['muster']['charts']) => set((s) => ({ ...s, muster: { ...s.muster, charts } }));

// --- Kurs, kleine Schritte, Nutzung -------------------------------------
/** Schreibt mit, wann die App offen ist und welche Seiten, wenn das eingeschaltet ist. Bleibt auf dem Handy und im eigenen Repo. */
export function benutze(wo?: string) { if (loaded.value && state.value.ready && !__DEMO__) set((s) => benutzt(s, nowDate(), wo), { quiet: true }); }
export const zeige = (a: Art) => set((s) => gezeigt(s, nowDate(), a), { quiet: true });
/** Zählt kleine Siege, damit das Foto kurz antworten kann. */
export const sieg = signal(0);
/** Ein kleiner Schritt ist beantwortet. "Gemacht" lässt das Licht durch die Fenster laufen. */
export function schritt(a: Art, r: 'ja' | 'reicht' | 'nein' | 'kleiner', g = 0) {
  const n = nowDate();
  set((s) => { const x = antwort(s, n, a, r, g); return a === 'licht' && r === 'ja' && g >= 2 ? { ...x, marks: mark(x, dayKey(n), { out: n.toISOString() }) } : x; });
  if (r === 'ja') sieg.value++;
}
/** Stimmt der Kurs noch? Rechnet nur neu, wenn ein neuer Tag beginnt oder neue Messwerte da sind. */
let kKey: unknown[] = [];
export function kursPruefen() {
  const s = state.value, k = [today.value, s.sleep, s.steps, s.weights, s.fasts, s.modules, s.plan.wake.goal];
  if (!loaded.value || !s.ready || !k.some((x, i) => x !== kKey[i])) return;
  kKey = k;
  set((q) => { const n = pruefe(q, today.value, muster.value.list), plan = schirmLeiter(n, today.value); return n === q && plan === q.plan ? q : { ...n, plan }; });
}
export const kursWaehlen = (id: KursId) => set((s) => waehle(s, today.value, id));
/** Der neue Kurs ist gelesen. */
export const kursGesehen = () => set((s) => (s.kurs?.neu ? { ...s, kurs: { ...s.kurs, neu: undefined } } : s));
/** Die App wählt wieder selbst. */
export const kursVonSelbst = () => set((s) => entscheide(s, today.value, muster.value.list));
export const freierTagHeute = (an: boolean) => set((s) => ({ ...s, marks: mark(s, today.value, { frei: an || undefined }) }));

// --- Gewicht -----------------------------------------------------------
export function addWeight(w: Omit<Weight, 't'> & { t?: string }, quiet = false) {
  const t = w.t ?? nowDate().toISOString(), before = state.value, lit = licht.value.an;
  const x: Weight = { ...w, t };
  set((s) => {
    const n = { ...s, weights: [...s.weights, x].sort((a, b) => Date.parse(a.t) - Date.parse(b.t)) };
    // Neustart: Die erste Messung ist der Ausgangspunkt.
    if (s.profile.restart) n.profile = { ...s.profile, restart: false, startKg: x.kg, startDay: dayKey(t) };
    return dayKey(t) === today.value && (w.src === 'waage' || w.src === 'hand') ? antwort(n, nowDate(), 'waage', 'ja') : n;
  });
  if (licht.value.an > lit) flash.value = { from: lit, to: licht.value.an }; else if (dayKey(t) === today.value) sieg.value++; // neue Fenster sind Antwort genug
  if (state.value.health.on) void writeWeight(x);
  if (!quiet) say(`${kg(x.kg)} kg eingetragen.`, () => { set(() => before); toast.value = null; });
}
const ignore = (s: State, key: string) => ({ ...s.health, ignore: [...(s.health.ignore ?? []).slice(-300), key] });
export const removeWeight = (t: string) => setUndo((s) => ({ ...s, weights: s.weights.filter((w) => w.t !== t), health: s.weights.find((w) => w.t === t)?.src === 'health' ? ignore(s, t) : s.health }), 'Messung gelöscht.');

// --- Fasten ------------------------------------------------------------
/** `still`: ohne Meldung, wenn das Blatt mit dem Bild ohnehin alles sagt. */
export function fastStart(at?: Date, goal = state.value.plan.fastGoal, still = false) {
  const n = nowDate(), t = at ?? guessStart(state.value, n), end = endOf(t, goal), fn = (s: State): State => ({ ...s, fasts: startFast(s.fasts, t, goal), marks: unskip(s, 'fasten') });
  if (still) set(fn); else setUndo(fn, end > n ? `Fasten läuft. Fertig ${when(end, n)}.` : `Fasten läuft seit ${clock(t)}.`);
}
export function fastEnd(at?: Date) {
  const t = at ?? nowDate(), f = running(state.value);
  if (!f) return;
  const min = (t.getTime() - Date.parse(f.start)) / MIN;
  setUndo((s) => ({ ...s, fasts: endFast(s.fasts, t) }), min < 60 ? 'Fasten verworfen, es war keine Stunde.' : `${fmtDur(min)} gefastet.`);
}
export function editFast(old: Fast, next: Partial<Fast>) { set((s) => ({ ...s, fasts: s.fasts.map((f) => (f.start === old.start ? { ...f, ...next } : f)).sort((a, b) => Date.parse(a.start) - Date.parse(b.start)) })); }
export const removeFast = (f: Fast) => setUndo((s) => ({ ...s, fasts: s.fasts.filter((x) => x.start !== f.start) }), 'Gelöscht.');
export function setGoal(h: number) {
  set((s) => { const f = running(s); return { ...s, plan: { ...s.plan, fastGoal: h }, fasts: f ? [...s.fasts.slice(0, -1), { ...f, goal: h }] : s.fasts }; });
}

// --- Essen -------------------------------------------------------------
export function addMeal(m: Omit<Meal, 'id'> & { id?: string }) {
  const meal: Meal = { ...m, id: m.id ?? uid() }, t = Date.parse(meal.t), f = running(state.value);
  let extra = '';
  setUndo((s) => {
    const n: State = { ...s, meals: [...s.meals, meal].sort((a, b) => Date.parse(a.t) - Date.parse(b.t)), marks: unskip(s, 'fasten', dayKey(meal.t)) };
    if (f && t >= Date.parse(f.start)) {
      const min = (t - Date.parse(f.start)) / MIN;
      // Innerhalb der ersten Stunde war noch nicht Schluss mit Essen: Der Beginn rückt nach.
      if (min < 60) n.fasts = startFast(s.fasts, new Date(t), f.goal); else { n.fasts = endFast(s.fasts, new Date(t)); extra = ` ${fmtDur(min)} gefastet.`; }
    }
    const known = s.foods.find((x) => x.name === meal.name);
    if (known) n.foods = s.foods.map((x) => (x === known ? { ...x, n: (x.n ?? 0) + 1 } : x));
    return meal.photo && dayKey(meal.t) === today.value ? antwort(n, nowDate(), 'foto', 'ja') : n;
  }, `${meal.name} eingetragen.`);
  if (extra && toast.value) toast.value = { ...toast.value, text: toast.value.text + extra };
  if (m.photo) sieg.value++;
}
export const editMeal = (id: string, next: Partial<Meal>) => set((s) => ({ ...s, meals: s.meals.map((m) => (m.id === id ? { ...m, ...next } : m)).sort((a, b) => Date.parse(a.t) - Date.parse(b.t)) }));
export function removeMeal(m: Meal) {
  setUndo((s) => ({ ...s, meals: s.meals.filter((x) => x.id !== m.id), health: m.id.startsWith('hc-') ? ignore(s, m.id) : s.health }), `${m.name} gelöscht.`);
  if (m.photo) setTimeout(() => { if (!state.value.meals.some((x) => x.photo === m.photo)) void dropPhoto(m.photo!); }, 15_000);
}
export function keepFood(name: string, kcal: number | undefined, prot: number | undefined, kind: Meal['kind']) {
  if (!name || state.value.foods.some((f) => f.name.toLowerCase() === name.toLowerCase())) return;
  set((s) => ({ ...s, foods: [...s.foods, { id: uid(), name, kcal: kcal ?? 0, prot, kind, n: 1 }] }));
}
export const removeFood = (id: string) => setUndo((s) => ({ ...s, foods: s.foods.filter((f) => f.id !== id) }), 'Kachel entfernt.');

// --- Tag ---------------------------------------------------------------
const mark = (s: State, day: string, m: Partial<State['marks'][string]>) => ({ ...s.marks, [day]: { ...s.marks[day], ...m } });
function unskip(s: State, key: string, day = today.value) { const m = s.marks[day]; return m?.skip?.includes(key) ? mark(s, day, { skip: m.skip.filter((k) => k !== key) }) : s.marks; }

/** Solange es nur um mehr Schlaf geht, wandert das Aufstehziel nicht nach vorn. */
const vor = (s: State, day: string) => (s.kurs?.id === 'schlaf' ? s.plan : advanceWake(s.plan, s.marks, day));

export function markUp(at?: Date) {
  const t = (at ?? nowDate()).toISOString(), day = dayKey(t), before = state.value;
  set((s) => {
    const n = { ...s, marks: mark(s, day, { up: t }) };
    const off = s.marks[addDays(day, -1)]?.off;
    const guess = sleepFromMarks(off, t);
    if (guess && !nights(s.sleep, day, 1)[0]) n.sleep = [...s.sleep, guess];
    n.plan = vor(n, day);
    return n;
  });
  const w = state.value.plan.wake;
  sieg.value++;
  say(w.now !== before.plan.wake.now ? `Stufe geschafft. Ab morgen ist ${w.now} dran.` : `Auf seit ${clock(t)}.`, () => { set(() => before); toast.value = null; });
}
export const markOff = () => { const n = nowDate(), day = dayKey(n); set((s) => ({ ...s, marks: mark(s, day, { off: n.toISOString() }) })); };
export const closeDay = (day = today.value) => setUndo((s) => ({ ...s, marks: mark(s, day, { closed: nowDate().toISOString() }) }), 'Tag vollständig.');
export const reopenDay = (day = today.value) => set((s) => ({ ...s, marks: mark(s, day, { closed: undefined }) }));
export const skip = (key: string, a?: Art) => setUndo((s) => { const n = { ...s, marks: mark(s, today.value, { skip: [...(s.marks[today.value]?.skip ?? []), key] }) }; return a ? antwort(n, nowDate(), a, 'nein') : n; }, 'Für heute weg.');
/** Gegessen, ohne mehr dazu zu sagen. */
export const nurAbhaken = () => addMeal({ t: nowDate().toISOString(), name: 'Mahlzeit', kind: 'mahlzeit' });
export const setFocus = (text: string) => set((s) => ({ ...s, focus: text.trim() ? { text: text.trim(), since: today.value } : undefined, marks: mark(s, today.value, { week: nowDate().toISOString() }) }));
export const toggleFocus = () => set((s) => (s.focus ? { ...s, focus: { ...s.focus, done: s.focus.done ? undefined : nowDate().toISOString() } } : s));
export const setSleep = (x: Sleep) => set((s) => { const day = dayKey(x.wake, 180); return { ...s, sleep: [...s.sleep.filter((o) => !(o.src === 'hand' && dayKey(o.wake, 180) === day)), x].sort((a, b) => Date.parse(a.wake) - Date.parse(b.wake)) }; });

// --- Merkzettel, Training, Plan ----------------------------------------
export const addNote = (text: string, kind: NoteKind) => { const t = text.trim(); if (t) set((s) => ({ ...s, notes: [{ id: uid(), t: nowDate().toISOString(), text: t, kind }, ...s.notes] })); };
export const toggleNote = (id: string) => set((s) => ({ ...s, notes: s.notes.map((n) => (n.id === id ? { ...n, done: n.done ? undefined : nowDate().toISOString() } : n)) }));
export const removeNote = (id: string) => setUndo((s) => ({ ...s, notes: s.notes.filter((n) => n.id !== id) }), 'Gelöscht.');
export const addTraining = (x: Training) => setUndo((s) => ({ ...s, training: [...s.training, x] }), 'Training eingetragen.');
export const setPlan = (p: Partial<Plan>) => set((s) => ({ ...s, plan: { ...s.plan, ...p } }));

/** Beim allerersten Mal nach Mitteilungen fragen, danach die Erinnerungen planen. */
export function askReminders() { void notifyAllowed(true).then(afterwards).catch(() => undefined); }

// --- Einlesen ----------------------------------------------------------
export function applySetup(text: string): string {
  const before = state.value, next = applyPatch(before, readPatch(text), today.value);
  next.ready = true;
  set(() => next); kursPruefen();
  if (!before.ready) askReminders();
  const d = { m: next.weights.length - before.weights.length, n: next.sleep.length - before.sleep.length };
  const got = [d.m > 0 && `${d.m} ${d.m === 1 ? 'Messung' : 'Messungen'}`, d.n > 0 && `${d.n} ${d.n === 1 ? 'Nacht' : 'Nächten'}`].filter(Boolean).join(' und ');
  return got ? `Übernommen, mit ${got}.` : 'Übernommen.';
}
export function importFddb(text: string): string {
  const r = parseFddb(text), { meals, added } = addMeals(state.value.meals, r.meals);
  if (!r.meals.length) throw new Error('In der Datei stehen keine Einträge mit Kalorien.');
  set((s) => ({ ...s, meals, modules: { ...s.modules, essen: 'kcal' } }));
  return added ? `${added} Einträge aus ${r.days} ${r.days === 1 ? 'Tag' : 'Tagen'} übernommen.` : 'Alles davon war schon da.';
}
/** Text oder Datei von außen: Einrichtung, Sicherung, Claudes Antwort oder FDDB-Export? */
export function importAny(text: string): string {
  const t = text.replace(/^\uFEFF/, '');
  if (/^\s*[{`]|panelka1:|```json/.test(t)) return applySetup(t);
  if (/^"?datum/i.test(t.trim()) || t.split('\n', 1)[0]!.split(';').length > 3) return importFddb(t);
  throw new Error('Damit kann die App nichts anfangen. Es muss eine Einrichtung, eine Sicherung, Claudes Antwort oder ein FDDB-Tagebuch sein.');
}

// --- Abgleich, Health Connect, Updates ----------------------------------
export const syncing = signal(false);
let checked = ''; // Repo, das in dieser Sitzung als privat bestätigt ist
let boxAt = 0;
function sortBox(box: Letter[]) { boxAt = Date.now(); letters.value = [...letters.value.filter((l) => l.id.startsWith('neu-')), ...box.filter((l) => !state.value.sync.seen.includes(l.id))]; }
/** Sieht nur nach Nachrichten, ohne den Stand abzulegen. Eine kleine Anfrage, also bei jedem Öffnen. */
export async function doInbox(gap: number): Promise<void> {
  const { repo, token, branch } = state.value.sync;
  if (!repo || !token || syncing.value || Date.now() - boxAt < gap) return;
  boxAt = Date.now();
  try { sortBox(await fetchLetters({ repo, token, branch }, http)); } catch { /* was fehlt, meldet der nächste Abgleich */ }
}
export async function doSync(o: { loud?: boolean } = {}): Promise<boolean> {
  const { repo, token, branch } = state.value.sync;
  if (!repo || !token || syncing.value) return false;
  syncing.value = true; clearTimeout(syncT);
  try {
    const cfg = { repo, token, branch };
    // Vor dem ersten Ablegen jedes Mal: Ist das Repo noch privat? Sonst geht nichts raus.
    if (checked !== repo) { await check(cfg, http); checked = repo; }
    await push(cfg, state.value, nowDate(), http, VERSION);
    const box = await fetchLetters(cfg, http);
    batch(() => {
      sortBox(box);
      set((s) => ({ ...s, sync: { ...s.sync, last: nowDate().toISOString(), error: undefined } }), { quiet: true });
    });
    void doBilder(cfg);
    if (o.loud) say('Abgeglichen.');
    return true;
  } catch (e) {
    const text = e instanceof SyncError ? e.message : `Keine Verbindung zu GitHub (${msg(e).slice(0, 120)}).`;
    set((s) => ({ ...s, sync: { ...s.sync, error: text } }), { quiet: true });
    if (o.loud) say(text);
    return false;
  } finally { syncing.value = false; }
}
let bilderAt = 0;
/** Neue Fotos fürs Haus holen, höchstens alle zehn Minuten nachsehen. */
async function doBilder(cfg: { repo: string; token: string; branch?: string }) {
  if (!native || Date.now() - bilderAt < 10 * MIN) return;
  bilderAt = Date.now();
  try { if (await holeAlbum(cfg, http)) album.value = await ladeAlbum(); } catch (e) { console.warn('Bilder:', msg(e)); }
}
export function letterDone(l: Letter, take: boolean) {
  const before = state.value;
  try {
    const next = take && l.patch ? applyPatch(before, l.patch, today.value) : before;
    set(() => ({ ...next, sync: { ...next.sync, seen: [...next.sync.seen.slice(-200), l.id], ...(take && l.patch ? { took: [...(next.sync.took ?? []).slice(-200), l.id] } : {}) } }));
    letters.value = letters.value.filter((x) => x.id !== l.id);
    if (take && l.patch) kursPruefen();
    if (take && l.patch) say('Übernommen.', () => { set(() => before); letters.value = [l, ...letters.value]; toast.value = null; });
  } catch (e) { say(msg(e)); }
}

let healthAt = 0;
export async function doHealth(force = false): Promise<string> {
  if (!native || !state.value.health.on || (!force && Date.now() - healthAt < 10 * MIN)) return '';
  healthAt = Date.now();
  try {
    const { uhr, last } = state.value.health, h = await pullHealth(nowDate(), uhr && last ? addDays(dayKey(last), -2) : undefined), before = state.value;
    set((s) => {
      const n = mergeHealth(s, h);
      n.marks = fillUps(n.sleep, n.marks, today.value, n.plan.wake.since);
      n.plan = vor(n, addDays(today.value, -1));
      return n;
    }, { quiet: !force });
    kursPruefen();
    if (state.value.plan.wake.now !== before.plan.wake.now && state.value.kurs?.ab === before.kurs?.ab) say(`Stufe geschafft. Jetzt ist ${state.value.plan.wake.now} dran.`);
    const n = state.value.sleep.length - before.sleep.length;
    return h.from.length ? `Gelesen: ${h.sleep.length} Nächte, ${Object.keys(h.steps).length} Tage Schritte${h.meals.length ? `, ${h.meals.length} Mahlzeiten` : ''}.${n > 0 ? '' : ' Nichts Neues.'}` : 'Health Connect gibt noch nichts frei.';
  } catch (e) { return msg(e); }
}

let updAt = 0;
export async function doUpdate(force = false) {
  if (!force && Date.now() - updAt < 60 * MIN) return;
  updAt = Date.now();
  const u = await checkUpdate();
  if (u.kind !== 'fehler' || force) updateInfo.value = u;
}

declare const __DEMO__: boolean;
export async function start(): Promise<void> {
  // Die Vorschau beginnt morgens, da läuft gerade ein Fasten und es gibt am meisten zu sehen.
  if (__DEMO__ && !new URLSearchParams(location.search).get('t')) setClock(`${dateKey(new Date())}T11:35:00`);
  const raw = __DEMO__ ? (await import('../../tests/ui/demo')).demo(nowDate(), { kcal: true, days: 120, perDay: 0.06, startKg: 101, goalKg: 83, spaet: true, fasting: nowDate().getHours() < 12 || nowDate().getHours() > 18 }) : await load();
  const al = await ladeAlbum();
  batch(() => { if (raw) state.value = hydrate(raw, today.value); album.value = al; loaded.value = true; });
  if (__DEMO__) say('Vorschau mit ausgedachten Zahlen.');
}
let leftAt = Date.now();
/** Nach einem Update liegt eine Notiz auf "Heute", was sich geändert hat. */
function whatsNew() {
  const id = `neu-${[...NEU.trim()].reduce((h, c) => (Math.imul(h, 33) ^ c.charCodeAt(0)) >>> 0, 5381).toString(36)}`, seen = state.value.sync.seen; // am Text erkannt: Kleine Versionen ohne neuen Text melden sich nicht noch einmal
  if (!native || seen.includes(id)) return;
  if (seen.some((x) => x.startsWith('neu-'))) letters.value = [{ id, at: nowDate().toISOString(), text: NEU.trim() }, ...letters.value.filter((l) => l.id !== id)];
  else set((s) => ({ ...s, sync: { ...s.sync, seen: [...s.sync.seen, id] } }), { quiet: true });
}
export function resume() {
  // Nach einer längeren Pause ist der richtige Moment für eine neue Version.
  if (updateInfo.value.kind === 'bereit' && !sheet.value && Date.now() - leftAt > 5 * MIN) { void applyUpdate(); return; }
  tick(); benutze(); kursPruefen(); whatsNew(); void doHealth(); void doUpdate(); afterwards();
  if (Date.now() - Date.parse(state.value.sync.last ?? '1970-01-01') > 30 * MIN) void doSync(); else void doInbox(15_000);
}
export function pause() {
  leftAt = Date.now();
  if (saveT) void flush(); if (syncT && state.value.sync.token) { syncT = undefined; void doSync(); } }
