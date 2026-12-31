import { describe, expect, it } from 'vitest';
import { defaults, hydrate } from '../src/core/state';
import { remindersFor } from '../src/core/remind';
import { sky, sunElevation } from '../src/core/sun';
import { byName, toHit } from '../src/core/off';
import { mergeHealth, toMeals, toSleep, watchSteps } from '../src/native/health';
import { newer } from '../src/native/updates';
import { week, weekDue } from '../src/core/week';
import { addDays, atDay } from '../src/core/time';
import { fillUps, nights } from '../src/core/sleep';
import { advanceWake, nextStep } from '../src/core/plan';

const D = (s: string) => new Date(s);
const base = () => { const s = defaults('2026-12-30'); s.ready = true; s.plan.wake.now = '10:30'; s.plan.eatTo = '18:30'; s.plan.screensOff = '00:15'; return s; };

describe('Erinnerungen', () => {
  it('kommen in der richtigen Reihenfolge und nie in der Vergangenheit', () => {
    const now = D('2026-12-30T11:00:00'), r = remindersFor(base(), now, 2);
    expect(r.every((x) => x.at > now)).toBe(true);
    expect(r.slice(0, 4).map((x) => x.title)).toEqual(['Snack', 'Abendessen', 'Jetzt fasten? Fertig um 12:00', 'Noch 15 Minuten']);
    expect(new Set(r.map((x) => x.id)).size).toBe(r.length);
  });
  it('legt "Bildschirm aus" um 00:15 auf die Nacht nach dem Tag', () => {
    const r = remindersFor(base(), D('2026-12-30T20:00:00'), 1);
    expect(r[0]!.at.getTime()).toBe(D('2026-12-31T00:00:00').getTime());
  });
  it('erinnert nicht an Mahlzeiten, die schon eingetragen sind', () => {
    const s = base(); s.meals = [{ id: 'a', t: D('2026-12-30T15:20:00').toISOString(), name: 'x', kind: 'snack' }];
    expect(remindersFor(s, D('2026-12-30T15:21:00'), 1).map((x) => x.title)).not.toContain('Snack');
  });
  it('sagt abends einmal, wann du fertig wärst, wenn du jetzt anfängst', () => {
    const s = base(), of = (x: typeof s, now: string) => remindersFor(x, D(now), 2).filter((r) => r.go === 'fasten' && r.title.startsWith('Jetzt'));
    expect(of(s, '2026-12-20T12:00:00')).toEqual([
      expect.objectContaining({ at: D('2026-12-20T20:00:00'), title: 'Jetzt fasten? Fertig um 12:00', body: 'Morgen: Genau zum Mittagessen.' }),
      expect.objectContaining({ at: D('2026-12-21T20:00:00') })]);
    s.fasts = [{ start: D('2026-12-20T18:35:00').toISOString(), goal: 16 }];           // läuft schon: heute nichts mehr, morgen wieder
    expect(of(s, '2026-12-20T18:36:00').map((r) => r.at)).toEqual([D('2026-12-21T20:00:00')]);
    expect(of(s, '2026-12-21T11:00:00').map((r) => r.at)).toEqual([D('2026-12-21T20:00:00'), D('2026-12-22T20:00:00')]);
    s.fasts = []; s.reminders.start = false; expect(of(s, '2026-12-20T12:00:00')).toEqual([]);
  });
  it('lässt Silvester aus', () => { expect(remindersFor(base(), D('2026-12-31T12:00:00'), 2).filter((r) => r.title.startsWith('Jetzt')).map((r) => r.at)).toEqual([D('2027-01-01T20:00:00')]); });
  it('passt zugeklappt auf den Sperrbildschirm', () => {
    const s = base(); s.modules.training = true; s.fasts = [{ start: D('2026-12-29T18:30:00').toISOString(), goal: 16 }];
    for (const r of remindersFor({ ...s, reminders: { ...s.reminders, window: true, training: true } }, D('2026-12-30T05:30:00'), 3)) { expect(r.title.length, r.title).toBeLessThanOrEqual(30); expect(r.body.length, r.body).toBeLessThanOrEqual(38); }
  });
  it('nennt schon beim Abendessen die Endzeit', () => {
    const s = base(), eve = () => remindersFor(s, D('2026-12-30T12:00:00'), 1).find((r) => r.title === 'Abendessen')!;
    expect(eve()).toMatchObject({ go: 'abend', body: 'Küche zu um 18:30, 16 h bis 10:30.' });
    s.reminders.start = false; expect(eve().body).toBe('Küche zu um 18:30.');
  });
  it('schaltet die neue Erinnerung auch bei einem alten Stand ein', () => {
    const { start: _weg, ...alt } = base().reminders; expect(hydrate({ ...base(), reminders: { ...alt, snack: false } }, '2026-12-30').reminders).toMatchObject({ start: true, snack: false });
  });
  it('meldet das Fastenziel', () => {
    const s = base(); s.fasts = [{ start: D('2026-12-29T18:30:00').toISOString(), goal: 16 }];
    const f = remindersFor(s, D('2026-12-30T08:00:00')).find((x) => x.title.startsWith('16'));
    expect(f?.at.getTime()).toBe(D('2026-12-30T10:30:00').getTime());
  });
  it('schweigt, wenn etwas ausgeschaltet ist', () => {
    const s = base(); for (const k of Object.keys(s.reminders)) (s.reminders as unknown as Record<string, boolean>)[k] = false;
    expect(remindersFor(s, D('2026-12-30T06:00:00'))).toEqual([]);
  });
});

describe('Himmel', () => {
  it('kennt Tag und Nacht', () => {
    expect(sunElevation(D('2026-12-21T11:25:00Z'), 50, 10)).toBeCloseTo(16.6, 0);
    expect(sunElevation(D('2026-06-21T11:25:00Z'), 50, 10)).toBeCloseTo(63.4, 0);
    expect(sunElevation(D('2026-12-30T02:00:00Z'))).toBeLessThan(-40);
    expect(sky(D('2026-12-30T02:00:00Z')).dark).toBe(1);
    expect(sky(D('2026-06-21T11:25:00Z')).dark).toBe(0);
  });
});

describe('Health Connect', () => {
  it('zählt Schritte wie die Uhr und lässt das Handy in der Tasche weg', () => {
    const st = (startDate: string, value: number, sourceId: string) => ({ dataType: 'steps' as const, value, unit: 'count' as const, startDate: D(startDate).toISOString(), endDate: D(startDate).toISOString(), sourceId }), G = 'com.garmin.android.apps.connectmobile';
    expect(watchSteps([st('2026-12-28T09:00:00', 1200, G), st('2026-12-28T23:50:00', 300, G), st('2026-12-28T09:05:00', 900, 'android'), st('2026-12-29T00:10:00', 80, G), st('2026-12-30T10:00:00', 500, 'android')])).toEqual({ '2026-12-28': 1500, '2026-12-29': 80 });
  });
  const night = { dataType: 'sleep' as const, value: 480, unit: 'minute' as const, startDate: '2026-12-29T02:00:00Z', endDate: '2026-12-29T10:00:00Z', platformId: 'n1', stages: [{ startDate: '', endDate: '', stage: 'awake' as const, durationMinutes: 25 }, { startDate: '', endDate: '', stage: 'deep' as const, durationMinutes: 90 }] };
  it('zieht Wachphasen ab', () => expect(toSleep(night).min).toBe(455));
  it('ist wiederholbar: zweimal einlesen verdoppelt nichts', () => {
    const h = { sleep: [toSleep(night)], steps: { '2026-12-29': 9000 }, weights: [{ t: '2026-12-29T10:30:00Z', kg: 100.4, src: 'health' as const }], meals: toMeals([{ dataType: 'dietaryEnergyConsumed', value: 610, unit: 'kilocalorie', startDate: '2026-12-29T12:00:00Z', endDate: '2026-12-29T12:01:00Z', sourceId: 'com.fddb', platformId: 'm1' }], []), from: [] };
    const a = mergeHealth(base(), h), b = mergeHealth(a, h);
    expect([b.sleep.length, b.weights.length, b.meals.length]).toEqual([1, 1, 1]);
    expect(b.steps['2026-12-29']).toBe(9000);
  });
  it('übernimmt eigene Einträge nicht noch einmal', () => {
    const s = base(); s.weights = [{ t: '2026-12-29T10:30:20Z', kg: 100.4, src: 'waage' }];
    expect(mergeHealth(s, { sleep: [], steps: {}, meals: [], weights: [{ t: '2026-12-29T10:30:00Z', kg: 100.4, src: 'health' }], from: [] }).weights).toHaveLength(1);
  });
  it('holt Gelöschtes nicht zurück und schaltet Kalorien ein, sobald welche kommen', () => {
    const w = { t: '2026-12-29T10:30:00Z', kg: 100.4, src: 'health' as const }, meals = toMeals([{ dataType: 'dietaryEnergyConsumed', value: 610, unit: 'kilocalorie', startDate: '2026-12-29T12:00:00Z', endDate: '2026-12-29T12:01:00Z', platformId: 'm1' }], []);
    const s = base(); s.health.ignore = [w.t];
    const a = mergeHealth(s, { sleep: [], steps: {}, meals, weights: [w], from: [] });
    expect(a.weights).toHaveLength(0); expect(a.modules.essen).toBe('kcal');
    expect(mergeHealth({ ...a, meals: [], health: { on: true, ignore: ['hc-m1'] } }, { sleep: [], steps: {}, meals, weights: [], from: [] }).meals).toHaveLength(0);
  });
  it('die Uhr schlägt den Tipp auf „Ich bin auf“, auch wenn der länger ist', () => {
    const s = hydrate({ ...base(), sleep: [{ bed: '2026-12-29T01:00:00Z', wake: '2026-12-29T10:30:00Z', min: 560, src: 'hand' }, toSleep(night)] }, '2026-12-30');
    expect(nights(s.sleep, '2026-12-29', 1)[0]!.min).toBe(455);
  });
});

describe('Lebensmittelsuche', () => {
  it('liest beide Antwortformen', async () => {
    const p = { code: '1', product_name: 'Skyr', brands: ['Marke'], nutriments: { 'energy-kcal_100g': '63', proteins_100g: 11 } };
    expect(toHit(p)).toEqual({ code: '1', name: 'Skyr', brand: 'Marke', kcal100: 63, prot100: 11 });
    expect(await byName('skyr', async () => ({ hits: [p, p] }))).toHaveLength(1);
    let n = 0;
    expect(await byName('skyr', async () => { if (n++ === 0) throw new Error('502'); return { products: [{ ...p, brands: 'Marke,Zweite' }] }; })).toHaveLength(1);
  });
  it('zeigt Passendes aus Deutschland zuerst', async () => {
    const p = (product_name: string, land: string, popularity_key = 0) => ({ product_name, countries_tags: [land], popularity_key, nutriments: { 'energy-kcal_100g': 60 + popularity_key } });
    const r = await byName('skyr natur', async () => ({ hits: [p('Kompott', 'en:germany'), p('Skyr natur', 'en:belgium', 9), p('Natur Skyr', 'en:germany', 1), p('Skyr Natur', 'en:germany', 5)] }));
    expect(r.map((x) => `${x.name} ${x.kcal100}`)).toEqual(['Skyr Natur 65', 'Natur Skyr 61', 'Skyr natur 69', 'Kompott 60']);
  });
  it('macht aus Marken-Kürzeln lesbare Namen', () => {
    const b = (brands: unknown) => toHit({ product_name: 'x', brands, nutriments: { 'energy-kcal_100g': 60 } })!.brand;
    expect([b(['xx:k-classic']), b(['xx:DELHAIZE']), b('Milram, DMK'), b(undefined)]).toEqual(['K Classic', 'DELHAIZE', 'Milram', '']);
  });
  it('wirft Unbrauchbares weg', () => { expect(toHit({ product_name: 'x', nutriments: {} })).toBeNull(); expect(toHit({ product_name: '', nutriments: { 'energy-kcal_100g': 50 } })).toBeNull(); });
});

it('vergleicht Versionen als Zahlen', () => {
  expect(newer('1.0.10', '1.0.9')).toBe(true); expect(newer('1.0.9', '1.0.10')).toBe(false);
  expect(newer('1.0.9', '1.0.9')).toBe(false); expect(newer('1.0.9', 'dev')).toBe(false);
});

describe('Aufstehen von der Uhr', () => {
  const zz = (d: string, w: string) => ({ bed: D(`${d}T01:00:00`).toISOString(), wake: D(`${d}T${w}:00`).toISOString(), min: 500, src: 'health' as const });
  it('zählt vergangene Tage ohne Tipp mit und rückt das Ziel vor', () => {
    const s = base(); s.plan.wake = { now: '10:30', goal: '07:30', step: 30, need: 3, since: '2026-12-27' };
    const m = fillUps([zz('2026-12-27', '10:20'), zz('2026-12-28', '10:40'), zz('2026-12-29', '09:50'), zz('2026-12-30', '06:00')], {}, '2026-12-30', '2026-12-27');
    expect(Object.keys(m).sort()).toEqual(['2026-12-27', '2026-12-28', '2026-12-29']);
    expect(advanceWake(s.plan, m, '2026-12-29').wake.now).toBe('10:00');
  });
  it('überschreibt eigene Tipps nicht', () => {
    const own = { '2026-12-29': { up: D('2026-12-29T09:00:00').toISOString() } };
    expect(fillUps([zz('2026-12-29', '10:20')], own, '2026-12-30', '2026-12-01')).toEqual(own);
  });
  it('bietet die gemessene Zeit an', () => {
    const s = base(); s.sleep = [zz('2026-12-30', '10:12')];
    expect(nextStep(s, D('2026-12-30T11:30:00')).alt).toBe('Auf seit 10:12');
  });
  it('sperrt Frühaufsteher nicht aus', () => {
    expect(nextStep(base(), D('2026-12-30T06:40:00')).alt).toBe('Ich bin auf');
    expect(nextStep(base(), D('2026-12-30T08:40:00')).id).toBe('auf');
  });
});

describe('Wochenblick', () => {
  const full = () => {
    const s = base(), end = '2027-01-03'; s.plan.wake.now = '10:30';
    for (let i = 0; i < 21; i++) {
      const d = addDays(end, -i), iso = (t: string, day = d) => atDay(day, t).toISOString();
      s.weights.push({ t: iso('10:40'), kg: 100 + i * 0.1, src: 'waage' });
      s.marks[d] = { up: iso(i % 7 < 5 ? '10:20' : '11:40') };
      s.sleep.push({ bed: iso('02:00', addDays(d, -1)), wake: iso('10:10'), min: i < 7 ? 480 : 420, src: 'health' });
      s.fasts.push({ start: iso('18:30', addDays(d, -1)), end: iso(i % 7 < 3 ? '12:00' : '09:00'), goal: 16 });
      s.steps[d] = i < 7 ? 9000 : 7000;
    }
    s.fasts.reverse(); s.weights.reverse(); return s;
  };
  it('zählt die letzten sieben Tage und die sieben davor', () => {
    const s = full(), a = week(s, '2027-01-03'), b = week(s, '2026-12-27');
    for (const x of [a.kg!, b.kg!]) { expect(x).toBeLessThan(-0.55); expect(x).toBeGreaterThan(-0.8); } // am Rand leicht gedämpft
    expect([a.sleep, b.sleep]).toEqual([480, 420]); expect([a.steps, b.steps]).toEqual([9000, 7000]);
    expect(a.up).toEqual({ hit: 5, of: 7 }); expect(a.fast).toEqual({ hit: 3, of: 7 });
  });
  it('behauptet nichts ohne Messungen', () => {
    const w = week(base(), '2027-01-03');
    expect([w.kg, w.sleep, w.steps, w.up.of, w.fast.of]).toEqual([null, null, null, 0, 0]);
  });
  it('kommt sonntags ab 17 Uhr und nur einmal', () => {
    const s = full();
    expect(weekDue(s, D('2027-01-03T16:50:00'))).toBe(false); expect(weekDue(s, D('2027-01-03T17:10:00'))).toBe(true); expect(weekDue(s, D('2027-01-02T18:00:00'))).toBe(false);
    s.marks['2027-01-03']!.week = 'x'; expect(weekDue(s, D('2027-01-03T17:10:00'))).toBe(false); expect(weekDue(base(), D('2027-01-03T17:10:00'))).toBe(false);
  });
});
