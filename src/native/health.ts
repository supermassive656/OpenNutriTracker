// Health Connect: die gemeinsame Ablage auf Android. Garmin Connect schreibt
// Schlaf und Schritte hinein, FDDB (Premium) die Kalorien.
import { Health } from '@capgo/capacitor-health';
import type { HealthDataType, HealthSample } from '@capgo/capacitor-health';
import type { Meal, Sleep, State, Weight } from '../core/state';
import { addDays, dayKey, dateKey, parseDay } from '../core/time';
import { native } from './env';

const READ: HealthDataType[] = ['sleep', 'steps', 'weight', 'dietaryEnergyConsumed', 'dietaryProtein'];
const OWN = 'app.panelka.haus', GARMIN = 'com.garmin.android.apps.connectmobile';

export async function healthThere(): Promise<boolean> {
  if (!native) return false;
  try { return (await Health.isAvailable()).available; } catch { return false; }
}

/** Fragt nach den Rechten. Gibt zurück, was erlaubt wurde. */
export async function askHealth(): Promise<HealthDataType[]> {
  const r = await Health.requestAuthorization({ read: READ, write: ['weight'], requestHistoryAccess: false });
  return r.readAuthorized;
}
export const openHealth = () => Health.openHealthConnectSettings();

export interface Pulled { sleep: Sleep[]; steps: Record<string, number>; weights: Weight[]; meals: Meal[]; from: string[]; uhr?: boolean }

/** `fresh`: Ab diesem Tag die Schritte einzeln lesen. Ohne Angabe die letzten 30 Tage. */
export async function pullHealth(now: Date, fresh?: string): Promise<Pulled> {
  const today = dayKey(now), out: Pulled = { sleep: [], steps: {}, weights: [], meals: [], from: [] };
  const startDate = parseDay(addDays(today, -29)).toISOString(), endDate = now.toISOString();
  const ok = (await Health.checkAuthorization({ read: READ })).readAuthorized;
  const read = async (dataType: HealthDataType) => (ok.includes(dataType) ? (await Health.readSamples({ dataType, startDate, endDate, limit: 1000, ascending: true })).samples : []);

  out.sleep = (await read('sleep')).map(toSleep).filter((x) => x.min >= 30);
  for (const w of await read('weight')) if (w.sourceId !== OWN && w.value > 20) out.weights.push({ t: w.startDate, kg: Math.round(w.value * 100) / 100, src: 'health' });
  out.meals = toMeals(await read('dietaryEnergyConsumed'), await read('dietaryProtein'));
  if (ok.includes('steps')) {
    const r = await Health.queryAggregated({ dataType: 'steps', startDate, endDate, bucket: 'day', aggregation: 'sum' });
    for (const x of r.samples) if (x.value > 0) out.steps[dateKey(new Date(x.startDate))] = Math.round(x.value);
    // Die Summe über alle Quellen zählt das Handy in der Tasche mit. Wo die Uhr etwas gemeldet hat, gilt die Uhr.
    const from = fresh && fresh > addDays(today, -29) ? fresh : addDays(today, -29);
    for (const d of Object.keys(out.steps)) if (d < from) delete out.steps[d]; // steht schon richtig da
    // Für heute bleibt die Summe: Die Uhr meldet oft erst Stunden später.
    try { const w = watchSteps((await Health.readSamples({ dataType: 'steps', startDate: parseDay(from).toISOString(), endDate, limit: 20_000, ascending: true })).samples); delete w[dateKey(now)]; Object.assign(out.steps, w); out.uhr = true; } catch { /* dann bleibt überall die Summe */ }
  }
  out.from = ok;
  return out;
}

/** Schritte je Kalendertag, nur von der Uhr. */
export function watchSteps(raw: HealthSample[]): Record<string, number> {
  const by: Record<string, number> = {};
  for (const x of raw) if (x.sourceId === GARMIN && x.value > 0) { const d = dateKey(new Date(x.startDate)); by[d] = (by[d] ?? 0) + x.value; }
  for (const d of Object.keys(by)) by[d] = Math.round(by[d]!);
  return by;
}

/** Wachphasen zählen nicht als Schlaf. */
export function toSleep(x: HealthSample): Sleep {
  const total = (Date.parse(x.endDate) - Date.parse(x.startDate)) / 60_000;
  const awake = (x.stages ?? []).filter((s) => s.stage === 'awake').reduce((a, s) => a + s.durationMinutes, 0);
  return { bed: x.startDate, wake: x.endDate, min: Math.round(total - awake), src: 'health' };
}

export function toMeals(kcal: HealthSample[], prot: HealthSample[]): Meal[] {
  const p = new Map(prot.map((x) => [x.platformId ?? x.startDate, x.value]));
  return kcal.filter((x) => x.sourceId !== OWN && x.value > 0).map((x) => {
    const m: Meal = { id: `hc-${x.platformId ?? x.startDate}`, t: x.startDate, name: x.sourceName || 'Health Connect', kind: x.value < 260 ? 'snack' : 'mahlzeit', kcal: Math.round(x.value) };
    const g = p.get(x.platformId ?? x.startDate);
    if (g != null) m.prot = Math.round(g);
    return m;
  });
}

/** Neues dazulegen. Eigene Messungen und Einträge gewinnen immer. */
export function mergeHealth(s: State, got: Pulled): State {
  const gone = new Set(s.health.ignore ?? []), h = { ...got, weights: got.weights.filter((w) => !gone.has(w.t)), meals: got.meals.filter((m) => !gone.has(m.id)) };
  const near = (a: string, b: string, min: number) => Math.abs(Date.parse(a) - Date.parse(b)) < min * 60_000;
  const weights = [...s.weights, ...h.weights.filter((w) => !s.weights.some((o) => near(o.t, w.t, 3) || (o.t.slice(0, 10) === w.t.slice(0, 10) && Math.abs(o.kg - w.kg) < 0.05)))];
  const sleep = [...s.sleep.filter((o) => !(o.src === 'health' && h.sleep.some((n) => near(n.bed, o.bed, 240)))), ...h.sleep.filter((n) => !s.sleep.some((o) => o.src !== 'health' && o.src !== 'hand' && near(o.wake, n.wake, 45)))];
  const ids = new Set(h.meals.map((m) => m.id));
  const meals = h.meals.length ? [...s.meals.filter((m) => !ids.has(m.id)), ...h.meals] : s.meals;
  const byT = (a: { t: string }, b: { t: string }) => Date.parse(a.t) - Date.parse(b.t);
  // Sobald Kalorien ankommen, zeigt die App sie auch.
  const modules = s.modules.essen === 'zeit' && h.meals.some((m) => !s.meals.some((o) => o.id === m.id)) ? { ...s.modules, essen: 'kcal' as const } : s.modules;
  return { ...s, modules, weights: weights.sort(byT), meals: [...meals].sort(byT), sleep: sleep.sort((a, b) => Date.parse(a.wake) - Date.parse(b.wake)), steps: { ...s.steps, ...h.steps }, health: { ...s.health, last: new Date().toISOString(), ...(h.uhr ? { uhr: true } : {}) } };
}

export async function writeWeight(w: Weight): Promise<void> {
  if (!native) return;
  await Health.saveSample({ dataType: 'weight', value: w.kg, unit: 'kilogram', startDate: w.t, endDate: w.t }).catch(() => undefined);
}
