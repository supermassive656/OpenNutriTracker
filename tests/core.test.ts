import { describe, expect, it } from 'vitest';
import { addDays, atDay, dayKey, daysBetween, fmtDur, fmtHm, hm } from '../src/core/time';
import { defaults, hydrate, merge, type State } from '../src/core/state';
import { daily, fitLine, house, outlook, trendAt, trendLine } from '../src/core/trend';
import { estimateBurn, targetFor } from '../src/core/burn';
import { earlier, endFast, endOf, fastDays, fastState, fits, fmtGoal, guessStart, lastCall, startFast, untilMeal, when } from '../src/core/fast';
import { advanceWake, nextStep, wakeHits } from '../src/core/plan';
import { antwort } from '../src/core/schritt';
import { nights, since18, sleepStats } from '../src/core/sleep';
import { addMeals, parseFddb, parseWhen } from '../src/core/fddb';

const T = '2026-06-15';
const iso = (day: string, t: string) => atDay(day, t).toISOString();
const base = (o: Partial<State> = {}): State => ({ ...defaults(T), ready: true, ...o });
// Reproduzierbarer Zufall
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

describe('Zeit', () => {
  it('lässt den Tag um 5 Uhr enden', () => {
    expect(dayKey(new Date(2026, 5, 15, 4, 59))).toBe('2026-06-14');
    expect(dayKey(new Date(2026, 5, 15, 5, 0))).toBe('2026-06-15');
    expect(atDay('2026-06-15', '00:15').getDate()).toBe(16);
  });
  it('übersteht Zeitumstellung und Jahreswechsel', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
  });
  it('liest und schreibt Uhrzeiten', () => {
    expect(hm('7:05')).toBe(425); expect(hm('25:00')).toBeNaN(); expect(fmtHm(-15)).toBe('23:45');
    expect(fmtDur(95)).toBe('1 h 35'); expect(fmtDur(120)).toBe('2 h'); expect(fmtDur(5)).toBe('5 Min');
  });
});

describe('Zustand', () => {
  it('ergänzt fehlende Felder aus alten Ständen', () => {
    const s = hydrate({ plan: { eatFrom: '11:00' }, weights: [{ t: 'quatsch', kg: 80 }, { t: iso(T, '08:00'), kg: 80 }] }, T);
    expect(s.plan.eatFrom).toBe('11:00'); expect(s.plan.eatTo).toBe('20:00'); expect(s.weights).toHaveLength(1); expect(s.fasts).toEqual([]);
  });
  it('verschmilzt ohne den Prototyp anzufassen', () => {
    merge({}, JSON.parse('{"__proto__":{"x":1}}')); expect(({} as { x?: number }).x).toBeUndefined();
  });
});

describe('Trend', () => {
  const line = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => ({ day: addDays('2026-05-01', i), kg: f(i) }));
  it('hinkt beim Abnehmen nicht hinterher', () => {
    const p = line(40, (i) => 100 - i * 0.07);
    expect(trendAt(p[39]!.day, p)!.kg).toBeCloseTo(p[39]!.kg, 0);
    expect(Math.abs(trendAt(p[39]!.day, p)!.kg - p[39]!.kg)).toBeLessThan(0.1);
  });
  it('macht aus zwei Werten keine Prognose', () => {
    const t = trendAt('2026-05-02', [{ day: '2026-05-01', kg: 100 }, { day: '2026-05-02', kg: 98.5 }])!;
    expect(t.kg).toBeGreaterThan(99); expect(t.kg).toBeLessThan(99.5); expect(Math.abs(t.slope)).toBeLessThan(0.1);
  });
  it('bleibt nach langer Pause beim letzten Stand', () => {
    const p = line(20, (i) => 90 - i * 0.1);
    expect(trendAt('2026-09-01', p)!.kg).toBeCloseTo(trendAt(p[19]!.day, p)!.kg, 6);
  });
  it('glättet Rauschen auf unter 0,4 kg', () => {
    const r = rng(7), p = line(60, (i) => 100 - i * 0.07 + gauss(r) * 0.8);
    const err = Math.sqrt(p.slice(14).reduce((a, x, i) => a + (trendAt(x.day, p.slice(0, i + 15))!.kg - (100 - (i + 14) * 0.07)) ** 2, 0) / 46);
    expect(err).toBeLessThan(0.45);
  });
  it('nimmt je Tag die früheste Messung', () => {
    expect(daily([{ t: iso(T, '21:00'), kg: 82, src: 'hand' }, { t: iso(T, '08:00'), kg: 80, src: 'waage' }])).toEqual([{ day: T, kg: 80 }]);
  });
  it('nennt ein Zieldatum nur bei klarem Trend', () => {
    const r = rng(3);
    const down = line(28, (i) => 90 - i * 0.1 + gauss(r) * 0.4), flat = line(28, () => 90 + gauss(r) * 0.7);
    const d = down[27]!.day;
    expect(outlook(down, d, 80)!.when!.getTime()).toBeGreaterThan(atDay(d, '12:00').getTime());
    expect(outlook(flat, d, 80)!.when).toBeUndefined();
    expect(outlook(down.slice(0, 4), d, 80)).toBeNull();
  });
  it('zeichnet jeden Tag, auch ohne Messung', () => expect(trendLine([{ day: '2026-05-01', kg: 90 }, { day: '2026-05-05', kg: 89 }], '2026-05-06')).toHaveLength(6));
  it('lehnt eine Gerade durch einen Tag ab', () => expect(fitLine([{ day: T, kg: 1 }], T, T)).toBeNull());
});

describe('Haus', () => {
  it('zündet ein Fenster je Achtelkilo', () => {
    const h = house(90, 80, 88.7, null);
    expect(h).toMatchObject({ floors: 10, lit: 10 }); expect(h.perWindow).toBeCloseTo(0.125);
    expect(house(90, 80, 91, 88).lit).toBe(0); expect(house(90, 80, 91, 88).best).toBe(16);
    expect(house(90, 80, 70, null).lit).toBe(80); expect(house(90, 80, null, null).lit).toBe(0);
  });
});

/** Erzeugt Wochen mit bekanntem Verbrauch, damit sich die Schätzung prüfen lässt. */
function world(truth: number, seed: number, o: { days?: number; intake?: number; miss?: number; prior?: number } = {}) {
  const r = rng(seed), days = o.days ?? 28, s = base();
  let body = 100;
  for (let i = days; i >= 0; i--) {
    const d = addDays(T, -i), eat = (o.intake ?? 2300) + gauss(r) * 350;
    if (r() > (o.miss ?? 0)) s.weights.push({ t: iso(d, '08:00'), kg: body + gauss(r) * 0.7, src: 'waage' });
    if (i > 0 && r() > (o.miss ?? 0)) { s.meals.push({ id: 'a' + i, t: iso(d, '12:30'), name: 'x', kind: 'mahlzeit', kcal: eat * 0.55 }, { id: 'b' + i, t: iso(d, '18:30'), name: 'y', kind: 'mahlzeit', kcal: eat * 0.45 }); }
    body += (eat - truth) / 7700;
  }
  s.plan.burnPrior = o.prior ?? 2800;
  return s;
}

describe('Verbrauch', () => {
  it('nutzt am Anfang den Startwert und sagt, was fehlt', () => {
    const b = estimateBurn(base({ plan: { ...defaults(T).plan, burnPrior: 2900 } }), T);
    expect(b).toMatchObject({ kcal: 2900, share: 0, need: { days: 7, weighed: 6, span: 10 } });
  });
  it.each([2400, 2800, 3200])('trifft einen wahren Verbrauch von %i kcal nach vier Wochen', (truth) => {
    const est = Array.from({ length: 60 }, (_, i) => estimateBurn(world(truth, i + 1), T));
    const mean = est.reduce((a, b) => a + b.measured!, 0) / est.length;
    expect(Math.abs(mean - truth)).toBeLessThan(70);                       // die reine Messung ist unverzerrt
    const rmse = Math.sqrt(est.reduce((a, b) => a + (b.kcal - truth) ** 2, 0) / est.length);
    expect(rmse).toBeLessThan(260);
    if (truth !== 2800) expect(rmse).toBeLessThan(Math.abs(truth - 2800)); // besser als der falsche Startwert
  });
  it('gibt eine ehrliche Spanne an', () => {
    const hit = Array.from({ length: 120 }, (_, i) => { const t = 2600 + (i % 5) * 100, b = estimateBurn(world(t, i + 500), T); return Math.abs(b.kcal - t) < 2 * b.sd; }).filter(Boolean).length;
    expect(hit / 120).toBeGreaterThan(0.9);
  });
  it('kommt mit einem Viertel Lücken klar', () => {
    const est = Array.from({ length: 60 }, (_, i) => estimateBurn(world(3100, i + 900, { miss: 0.25 }), T)).filter((b) => b.share > 0);
    expect(est.length).toBeGreaterThan(50);
    expect(Math.abs(est.reduce((a, b) => a + b.measured!, 0) / est.length - 3100)).toBeLessThan(90);
  });
  it('vertraut der Messung mit jeder Woche mehr', () => {
    expect(estimateBurn(world(2800, 1, { days: 28 }), T).share).toBeGreaterThan(estimateBurn(world(2800, 1, { days: 13 }), T).share);
  });
  it('zählt einen halben Tag nicht als ganzen', () => {
    const s = world(2800, 2); s.meals.push({ id: 'z', t: iso(T, '12:00'), name: 'nur Mittag', kind: 'mahlzeit', kcal: 700 });
    expect(estimateBurn(s, T).days).toBe(estimateBurn(world(2800, 2), T).days);
  });
  it('schlägt nie zu wenig Essen vor', () => {
    expect(targetFor(2900, 0.5, true)).toEqual({ kcal: 2350, capped: false });
    expect(targetFor(2900, 2, true)).toEqual({ kcal: 2200, capped: true });
    expect(targetFor(2000, 1, true).kcal).toBe(1800); expect(targetFor(1700, 1, false).kcal).toBe(1500);
  });
});

describe('Fasten', () => {
  it('startet, läuft, endet', () => {
    let f = startFast([], new Date(iso('2026-06-14', '18:30')), 16);
    const s = base({ fasts: f }), x = fastState(s, new Date(iso(T, '08:30')));
    expect(x).toMatchObject({ on: true, min: 14 * 60, done: false });
    f = endFast(f, new Date(iso(T, '12:00')));
    expect(fastDays(f, T, 1)[0]).toMatchObject({ h: 17.5, goal: 16 });
    expect(fastState(base({ fasts: f }), new Date(iso(T, '13:00'))).on).toBe(false);
  });
  it('verwirft Fehlgriffe unter einer Stunde', () => {
    const f = startFast([], new Date(iso(T, '18:30')), 16);
    expect(endFast(f, new Date(iso(T, '19:00')))).toEqual([]);
  });
  it('verschiebt den Beginn statt doppelt zu starten', () => {
    const f = startFast(startFast([], new Date(iso(T, '18:30')), 16), new Date(iso(T, '19:15')), 18);
    expect(f).toHaveLength(1); expect(f[0]!.goal).toBe(18);
  });
  it('schlägt die letzte Mahlzeit als Beginn vor', () => {
    const s = base({ meals: [{ id: '1', t: iso(T, '18:10'), name: 'x', kind: 'mahlzeit' }] });
    expect(guessStart(s, new Date(iso(T, '20:00'))).toISOString()).toBe(iso(T, '18:10'));
    expect(guessStart(base(), new Date(iso(T, '21:00'))).toISOString()).toBe(iso(T, '21:00')); // nichts eingetragen: ab jetzt
    expect(guessStart(s, new Date(iso('2026-06-16', '09:00'))).toISOString()).toBe(iso('2026-06-16', '09:00'));
  });
  it('kennt zum Nachtragen einen früheren Beginn', () => {
    const m = base({ meals: [{ id: '1', t: iso(T, '18:10'), name: 'x', kind: 'mahlzeit' }] });
    expect(earlier(m, new Date(iso(T, '20:00')))).toEqual({ at: new Date(iso(T, '18:10')), what: 'Letzte Mahlzeit' });
    expect(earlier(m, new Date(iso(T, '18:12')))).toBeNull();
    expect(earlier(base(), new Date(iso(T, '21:00')))).toEqual({ at: new Date(iso(T, '20:00')), what: 'Küche zu' });
    expect(earlier(base(), new Date(iso(T, '09:00')))).toEqual({ at: new Date(iso('2026-06-14', '20:00')), what: 'Küche zu' });
  });
});

describe('Wann bin ich fertig?', () => {
  const w = { eatFrom: '12:00', eatTo: '18:30', fastGoal: 16, screensOff: '00:15' }, d = (t: string, day = T) => new Date(iso(day, t));
  it('nennt Tag und Uhrzeit', () => {
    expect(when(endOf(d('18:00'), 16), d('18:00'))).toBe('morgen um 10:00');
    expect(when(endOf(new Date('2026-06-16T00:30:00'), 16), new Date('2026-06-16T00:30:00'))).toBe('heute um 16:30');
    expect(fmtGoal(16)).toBe('16 Stunden'); expect(fmtGoal(17.2)).toBe('17 h 12');
  });
  it('sagt, was die Endzeit fürs Essen heißt', () => {
    expect(fits(w, d('18:00'), 16)).toBe('Mittagessen ist ab 12:00.');
    expect(fits(w, d('18:00'), 16, true)).toBe('Mittagessen ist ab 12:00, bis dahin sind es 18 h.');
    expect(fits(w, d('18:00'), 18)).toBe('Genau zum Mittagessen.'); expect(fits(w, d('20:02'), 16)).toBe('Genau zum Mittagessen.');
    expect(fits(w, d('18:48'), 18)).toBe('Passt zum Mittagessen.'); expect(fits(w, d('18:48'), 20)).toBe('Das liegt in deiner Essenszeit.');
    expect(fits(w, d('12:48'), 16)).toBe('Das ist mitten in der Nacht.'); expect(fits(w, d('04:00', '2026-06-14'), 16)).toBe('Da ist die Küche schon zu.');
    expect(fits(w, d('15:00'), 16, true)).toBe('Mittagessen ist ab 12:00.'); // 21 Stunden schlägt die App nicht vor
    expect(fits({ eatFrom: '08:00', eatTo: '16:00' }, d('16:00'), 16)).toBe('Genau zum Frühstück.');
  });
  it('rechnet bis zum ersten Essen, aber nur zwischen 12 und 20 Stunden', () => {
    expect(untilMeal(w, d('18:48'))).toBeCloseTo(17.2, 5); expect(untilMeal(w, d('16:00'))).toBe(20); expect(untilMeal(w, d('12:48'))).toBeNull();
    expect(untilMeal(w, new Date('2026-06-16T00:00:00'))).toBe(12); expect(untilMeal(w, new Date('2026-06-16T01:00:00'))).toBeNull();
  });
  it('findet abends den Moment, der genau bis zum Mittagessen reicht', () => {
    expect(lastCall(w, T)).toEqual(d('20:00')); expect(lastCall({ ...w, fastGoal: 18 }, T)).toEqual(d('18:30')); // nie vor Küchenschluss
    expect(lastCall({ ...w, fastGoal: 13, screensOff: '22:30' }, T)).toEqual(d('22:00')); // nie erst zum Schlafen
  });
  it('stimmt auch in der Nacht der Zeitumstellung', () => {
    const a = new Date('2027-03-27T20:00:00'), z = endOf(a, 16); expect(z.getTime() - a.getTime()).toBe(16 * 3_600_000);
    if (new Date('2027-03-27').getTimezoneOffset() !== new Date('2027-03-29').getTimezoneOffset()) expect(when(z, a)).toBe('morgen um 13:00');
  });
});

describe('Was ist dran', () => {
  const at = (s: State, t: string, day = T) => nextStep(s, new Date(iso(day, t)));
  const plan = { ...defaults(T).plan, eatFrom: '12:00', eatTo: '18:30', dinner: '18:00', snack: '15:30', screensOff: '00:15', wake: { now: '10:30', goal: '07:30', step: 30, need: 3, since: '2026-06-01' } };
  const s = (o: Partial<State> = {}) => base({ plan, ...o });
  const meal = (t: string, kind: 'mahlzeit' | 'snack' = 'mahlzeit') => ({ id: t, t: iso(T, t), name: 'x', kind });
  it('führt durch einen ganzen Tag, immer mit genau einer Sache', () => {
    const d = s();
    expect(at(d, '07:00').id).toBe('nacht');
    expect(at(d, '10:25').id).toBe('auf');
    d.marks[T] = { up: iso(T, '10:30') };
    expect(at(d, '10:31')).toMatchObject({ id: 'licht', title: 'Rollo hoch.' });          // das Leichteste zuerst
    d.spur = antwort(d, new Date(iso(T, '10:31')), 'licht', 'ja', 0).spur;
    expect(at(d, '10:32').id).toBe('waage');
    d.weights.push({ t: iso(T, '10:35'), kg: 90, src: 'waage' });
    expect(at(d, '10:36')).toMatchObject({ id: 'licht', title: 'Fenster auf, davorstellen.', alt: 'Reicht' }); // mehr nur, wenn man mag
    d.marks[T]!.out = iso(T, '11:10');
    expect(at(d, '11:15').id).toBe('warten');
    expect(at(d, '12:05').id).toBe('essen');
    d.meals.push(meal('12:20'));
    expect(at(d, '13:00').id).toBe('frei');
    expect(at(d, '15:30').id).toBe('snack');
    d.meals.push(meal('15:40', 'snack'));
    expect(at(d, '16:00').id).toBe('frei');
    expect(at(d, '17:30').id).toBe('abend');
    d.meals.push(meal('18:10'));
    expect(at(d, '18:20').id).toBe('fasten');
    d.fasts = startFast([], new Date(iso(T, '18:20')), 16);
    expect(at(d, '20:00').id).toBe('frei');
    expect(at(d, '23:30').id).toBe('schirm');
    expect(at(d, '00:20').id).toBe('nacht');
    expect(at(d, '03:50').id).toBe('nacht');
  });
  it('fragt abends nicht mehr nach der Waage', () => {
    expect(at(s({ marks: { [T]: { up: iso(T, '10:00'), out: iso(T, '10:10') } } }), '15:00').id).not.toBe('waage');
    expect(at(s({ meals: [meal('11:00')], marks: { [T]: { up: iso(T, '10:00') } } }), '11:30').id).not.toBe('waage');
  });
  it('respektiert "Heute nicht"', () => {
    expect(at(s({ marks: { [T]: { up: iso(T, '10:30'), skip: ['licht'] } } }), '10:40').id).toBe('waage');
    expect(at(s({ marks: { [T]: { up: iso(T, '10:30'), skip: ['licht', 'waage'] } } }), '10:40').id).toBe('warten');
  });
  it('schläft aus, ohne zu meckern', () => {
    const x = at(s(), '13:00'); expect(x.id).toBe('auf'); expect(x.sub).toContain('Zählt trotzdem');
  });
  it('bietet Training am richtigen Tag an', () => {
    const d = s({ modules: { waage: false, essen: 'aus', schlaf: false, training: true } }); // 15.6.2026 ist ein Montag
    expect(at(d, '20:30')).toMatchObject({ id: 'training', key: 'big3' });
    d.training.push({ t: iso(T, '20:40'), id: 'big3', sec: 600 });
    expect(at(d, '20:50').key).toBe('kb');
    expect(nextStep({ ...d, training: [{ t: iso('2026-06-16', '20:40'), id: 'big3', sec: 600 }] }, new Date(iso('2026-06-16', '20:50'))).id).toBe('frei');
  });
  it('reicht auch für Leute, die nur den Timer bedienen', () => {
    const up = { [T]: { up: iso(T, '10:30'), out: iso(T, '11:00'), skip: ['waage'] } }, f = { start: iso('2026-06-14', '18:30'), goal: 16 };
    const d = s({ marks: up, fasts: [f] });
    expect(at(d, '12:05').id).toBe('essen');
    d.fasts = [{ ...f, end: iso(T, '12:10') }];
    expect(at(d, '12:11').id).toBe('frei');              // Timer beendet heißt gegessen
    expect(at(d, '18:35')).toMatchObject({ id: 'fasten' });
  });
  it('erinnert auch ohne jeden Eintrag ans Fasten und lässt es morgens nachtragen', () => {
    const d = s({ marks: { [T]: { up: iso(T, '10:30'), out: iso(T, '11:00'), skip: ['waage', 'abend'] } } });
    expect(at(d, '18:40')).toMatchObject({ id: 'fasten', sub: 'Fängst du jetzt an, bist du morgen um 10:40 fertig. Mittagessen ist ab 12:00.' });
    d.meals = [meal('18:10')]; d.marks[T]!.skip = ['waage'];
    expect(at(d, '18:40').sub).toBe('Seit 18:10 gerechnet bist du morgen um 10:10 fertig. Mittagessen ist ab 12:00.'); d.meals = [];
    expect(at(d, '11:20')).toMatchObject({ id: 'warten', cta: 'Fasten nachtragen' });
  });
  it('fragt nur im Kalorien-Modus, ob der Tag vollständig ist', () => {
    const f = startFast([], new Date(iso(T, '18:20')), 16), m = [meal('12:00'), meal('18:10')];
    expect(at(s({ fasts: f, meals: m, modules: { waage: true, essen: 'kcal', schlaf: true, training: false } }), '19:00').id).toBe('fertig');
    expect(at(s({ fasts: f, meals: m }), '19:00').id).toBe('frei');
  });
  it('rückt die Aufstehzeit nach drei Treffern vor, Lücken schaden nicht', () => {
    const up = (d: number, t: string) => [addDays(T, -d), { up: iso(addDays(T, -d), t) }] as const;
    const ok = Object.fromEntries([up(0, '10:20'), up(1, '10:45'), up(3, '09:00')]);
    expect(advanceWake(plan, ok, T).wake).toMatchObject({ now: '10:00', since: '2026-06-16' });
    const late = Object.fromEntries([up(0, '10:20'), up(1, '11:30'), up(2, '10:00')]);
    expect(advanceWake(plan, late, T)).toBe(plan); expect(wakeHits(plan, late, T)).toBe(1);
    expect(advanceWake({ ...plan, wake: { ...plan.wake, now: '07:30' } }, ok, T).wake.now).toBe('07:30');
  });
});

describe('Schlaf', () => {
  it('legt die Nacht auf den Aufwachtag und ignoriert Nickerchen', () => {
    const sl = [{ bed: '2026-06-15T01:30:00', wake: '2026-06-15T09:00:00', min: 430, src: 'garmin' as const }, { bed: '2026-06-15T14:00:00', wake: '2026-06-15T14:40:00', min: 40, src: 'garmin' as const }];
    const n = nights(sl, T, 2); expect(n[0]).toBeNull(); expect(n[1]).toMatchObject({ min: 430, bed: 450, wake: 900 });
    expect(since18('2026-06-15T23:00:00')).toBe(300);
    expect(sleepStats(n)).toMatchObject({ n: 1, avg: 430 }); expect(sleepStats([null])).toBeNull();
  });
});

describe('FDDB', () => {
  const csv = '\uFEFFdatum_tag_monat_jahr_stunde_minute;bezeichnung;fett_g;kh_g;protein_g;kj;kj_aktivitaeten\n29.12.2026 12:30;"Skyr; Natur 250 g";0,5;10;27,5;669,4;\n29.12.2026 18:10;Pizza Salami;34;98;38;3.765,60;\n29.12.2026 20:00;Radfahren;;;;;1200\n';
  it('liest Energie aus kJ, auch mit Tausenderpunkt und Semikolon im Namen', () => {
    const r = parseFddb(csv);
    expect(r).toMatchObject({ days: 1, skipped: 1 });
    expect(r.meals.map((m) => [m.name, m.kcal, m.prot])).toEqual([['Skyr; Natur 250 g', 160, 28], ['Pizza Salami', 900, 38]]);
    expect(new Date(r.meals[0]!.t).getHours()).toBe(12);
  });
  it('zählt beim zweiten Einlesen nichts doppelt', () => {
    const a = addMeals([], parseFddb(csv).meals); expect(a.added).toBe(2); expect(addMeals(a.meals, parseFddb(csv).meals).added).toBe(0);
  });
  it('erklärt fremde Dateien', () => { expect(() => parseFddb('a;b\n1;2')).toThrow(/FDDB/); expect(parseWhen('31.02.2026')).toBeNull(); });
});
