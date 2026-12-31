import { describe, expect, it } from 'vitest';
import type { State } from '../src/core/state';
import { applyPatch } from '../src/core/bridge';
import { defaults, hydrate } from '../src/core/state';
import { addDays, parseDay } from '../src/core/time';
import { about, findAll, natural, pair, satz, table, thirds, weekdays, dots } from '../src/core/muster';
import { bh, change, degroup, detrend, pT, pZ, relate, signedRank, spearman, theilSen } from '../src/core/stats';

// Vergleichswerte aus SciPy 1.18, ausgedachte Zahlen.
const X = [480, 507, 455, 400, 439, 391, 485, 601, 436, 424, 524, 512, 489, 396, 477, 543, 359, 439, 309, 364, 314, 459, 366, 504, 494, 463, 253, 432, 476, 490, 342, 437, 392, 407, 575, 407, 477, 560, 427, 470, 490, 486, 370, 487, 602, 341, 557, 491, 422, 660, 549, 372, 487, 532, 463, 541, 474, 540, 609, 419];
const Y = [412, 359, 420, 369, 386, 433, 451, 408, 343, 380, 417, 264, 368, 436, 477, 410, 441, 398, 470, 549, 457, 392, 478, 381, 381, 342, 513, 397, 472, 434, 468, 462, 424, 500, 352, 472, 324, 381, 325, 283, 377, 343, 465, 531, 289, 432, 374, 424, 418, 298, 408, 485, 334, 369, 411, 306, 419, 319, 394, 442];

describe('Statistik gegen SciPy', () => {
  it('Rangkorrelation, p-Werte und robuste Steigung', () => {
    expect(spearman(X, Y)).toBeCloseTo(-0.5953588555, 9); expect(theilSen(X, Y)).toBeCloseTo(-0.4470884658, 9);
    const r = -0.5953588555162653; expect(pT(r * Math.sqrt(58 / (1 - r * r)), 58) / 5.238005381254365e-7).toBeCloseTo(1, 5);
    for (const [t, df, p] of [[0.3, 5, 0.7762490422632745], [1.7, 12, 0.11487986539520925], [2.4, 100, 0.01824553838771619], [4.8, 58, 1.1532550343414967e-05], [9, 20, 1.8040416180193572e-08]]) expect(pT(t!, df!) / p!).toBeCloseTo(1, 5);
    for (const [z, p] of [[0.1, 0.920344325445942], [1, 0.31731050786291415], [1.96, 0.04999579029644087], [3.3, 0.0009668482847675549], [5, 5.733031437583866e-07]]) expect(pZ(z!) / p!).toBeCloseTo(1, 5);
  });
  it('Vorzeichen-Rang-Test und Benjamini-Hochberg', () => {
    expect(signedRank([12, -3, 45, 60, 8, 22, -10, 31, 75, 5, 18, 40])).toBeCloseTo(0.0048828125, 12);
    bh([0.001, 0.008, 0.039, 0.041, 0.042, 0.06, 0.074, 0.205]).forEach((q, i) => expect(q).toBeCloseTo([0.008, 0.032, 0.06720000000000001, 0.06720000000000001, 0.06720000000000001, 0.07999999999999999, 0.08457142857142856, 0.205][i]!, 10));
  });
  it('findet den Zeitpunkt eines Wechsels, aber keinen, wo nichts wechselt', () => {
    const a = change([5, 3, 6, 4, 5, 7, 4, 6, 5, 14, 15, 13, 16]); expect([a.at, a.r]).toEqual([9, 1]); expect(a.p).toBeLessThan(0.01);
    expect(change([5, 3, 6, 4, 5, 7, 4, 6, 5, 4, 5, 3, 6]).p).toBeGreaterThan(0.3); expect(change([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]).p).toBeLessThan(0.01);
  });
  it('zieht langsames Driften und den Unterschied Werktag/Wochenende ab', () => {
    const a = Array.from({ length: 90 }, (_, i) => 100 + i * 2 + (i % 2 ? 5 : -5)), d = detrend(a).slice(20, 70); expect(Math.max(...d.map((v) => Math.abs(v!)))).toBeLessThan(8);
    expect(degroup([1, 1, 1, 9, 9, 9], [false, false, false, true, true, true], 3)).toEqual([0, 0, 0, 0, 0, 0]);
    // Zwei Reihen, die beide nur steigen, hängen danach nicht mehr zusammen
    let s = 3; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 20, u = Array.from({ length: 100 }, (_, i) => i * 3 + R()), v = Array.from({ length: 100 }, (_, i) => i * 5 + R());
    expect(relate(u, v)!.r).toBeGreaterThan(0.95); expect(relate(detrend(u), detrend(v))!.p).toBeGreaterThan(0.05);
  });
});

/** Fester Zufall, damit der Test jedes Mal dasselbe prüft. */
function dice(seed: number) { let s = seed; const u = () => (s = (s * 16807) % 2147483647) / 2147483647; return { u, n: () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u()) }; }
const TODAY = '2026-12-30';
/** Ein erfundener Mensch. Ohne `o` hängt bei ihm nichts mit nichts zusammen. */
function person(seed: number, n: number, o: { bed?: number; frei?: number; stufe?: number } = {}): State {
  const { u, n: N } = dice(seed), s = defaults(TODAY), ar = () => { let x = N(); return () => (x = 0.35 * x + 0.937 * N()); }, a = ar(), b = ar(), d = ar(), e = ar(), f = ar();
  for (let i = 0; i < n; i++) {
    const day = addDays(TODAY, i - n + 1), D = parseDay(day), at = (m: number) => new Date(D.getFullYear(), D.getMonth(), D.getDate(), 0, Math.round(m)).toISOString(), free = D.getDay() % 6 === 0, x = a();
    s.sleep.push({ bed: at(30 + 55 * x + (i > n - 29 ? o.stufe ?? 0 : 0)), wake: at(480 + 45 * b() + (free ? o.frei ?? 0 : 0)), min: Math.round(390 + 60 * ((o.bed ?? 0) * x + Math.sqrt(1 - (o.bed ?? 0) ** 2) * N())), src: 'garmin' });
    s.steps[day] = Math.round(Math.max(1500, 9000 + 3000 * d())); s.weights.push({ t: at(500), kg: 100 + 0.5 * e(), src: 'waage' });
    s.meals.push({ id: `m${i}`, t: at(1140 + 40 * f()), name: 'x', kind: u() < 0.35 ? 'suess' : 'mahlzeit' }); if (i) s.fasts.push({ start: at(-240 + 40 * N()), end: at(720 + 50 * N()), goal: 16 });
  }
  return hydrate(s, TODAY);
}

describe('Muster-Suche', () => {
  it('erfindet kaum etwas: 200 Menschen ohne Zusammenhang, je 16 Wochen', () => {
    let falsch = 0, fragen = 0;
    for (let k = 0; k < 200; k++) { const l = findAll(person(1000 + k * 7919, 112), TODAY).list.filter((m) => m.status !== 'wenig' && m.id !== 'sleep-sleep-1'); fragen += l.length; if (l.some((m) => m.status === 'klar')) falsch++; }
    expect(fragen / 200).toBeGreaterThan(18); expect(falsch / 200).toBeLessThanOrEqual(0.08);
  }, 60_000);
  it('findet starke Muster in der richtigen Richtung', () => {
    let a = 0, b = 0, c = 0; const K = 40;
    for (let k = 0; k < K; k++) {
      const { list } = findAll(person(50 + k * 104729, 112, { bed: -0.5, frei: 75, stufe: 100 }), TODAY), of = (id: string) => list.find((m) => m.id === id)!;
      if (of('bed-sleep-0').status === 'klar' && of('bed-sleep-0').title === 'Je später du einschläfst, desto kürzer schläfst du.') a++;
      if (of('frei-wake').status === 'klar' && /^Am Wochenende wachst du .* später auf\.$/.test(of('frei-wake').title)) b++;
      if (['klar', 'hinweis'].includes(of('verlauf-bed').status) && /^Seit (Ende November|Anfang Dezember) schläfst du .* später ein als davor\.$/.test(of('verlauf-bed').title)) c++;
    }
    expect(a / K).toBeGreaterThan(0.85); expect(b / K).toBeGreaterThan(0.85); expect(c / K).toBeGreaterThan(0.6);
  }, 60_000);
  /** Nur Nächte und Schritte, dafür über Jahre. `je`: Minuten später eingeschlafen pro Stunde später aufgewacht. */
  const lang = (seed: number, n: number, o: { je?: number; frei?: number; jahr?: number } = {}): State => {
    const { n: N } = dice(seed), s = defaults(TODAY); let wach = 480;
    for (let i = 0; i < n; i++) {
      const day = addDays(TODAY, i - n + 1), D = parseDay(day), at = (m: number) => new Date(D.getFullYear(), D.getMonth(), D.getDate(), 0, Math.round(m)).toISOString(), free = D.getDay() % 6 === 0, w = (o.jahr ?? 0) * Math.cos((2 * Math.PI * i) / 365);
      const bed = 60 + w + ((o.je ?? 0) * (wach - 480 - w / 2)) / 60 + 50 * N(); wach = 480 + w / 2 + 50 * N(); s.sleep.push({ bed: at(bed), wake: at(wach), min: Math.round(400 + (free ? o.frei ?? 0 : 0) + 25 * N()), src: 'garmin' }); s.steps[day] = Math.round(Math.max(1500, 9000 + 3000 * N()));
    }
    return hydrate(s, TODAY);
  };
  it('erfindet auch mit drei Jahren Daten nichts, selbst wenn alles mit den Jahreszeiten schwankt', () => {
    let falsch = 0; for (let k = 0; k < 24; k++) if (findAll(lang(300 + k * 7919, 1050, { jahr: k % 2 ? 80 : 0 }), TODAY).list.some((m) => m.status === 'klar' && m.kind !== 'verlauf' && m.id !== 'sleep-sleep-1')) falsch++; expect(falsch).toBeLessThanOrEqual(1);
  }, 60_000);
  it('erkennt mit Jahren an Daten auch einen schwachen Zusammenhang und seine Größe', () => {
    const of = (n: number, k: number) => findAll(lang(40 + k * 104729, n, { je: 15 }), TODAY).list.find((m) => m.id === 'wake-bed-1')!, viel = Array.from({ length: 12 }, (_, k) => of(1050, k)), wenig = Array.from({ length: 24 }, (_, k) => of(112, k));
    expect(viel.filter((m) => m.status === 'klar').length).toBeGreaterThanOrEqual(11); expect(wenig.filter((m) => m.status === 'klar').length).toBeLessThan(12); const je = viel.map((m) => m.je!).sort((a, b) => a - b); expect(je[0]).toBeGreaterThan(7); expect(je[11]).toBeLessThan(22); expect(Math.abs(je[6]! - 15)).toBeLessThan(3);
  }, 60_000);
  it('zählt nicht mit, was zwar messbar, aber winzig ist', () => {
    let klein = 0; for (let k = 0; k < 12; k++) { const m = findAll(lang(70 + k * 104729, 1050, { frei: 9 }), TODAY).list.find((x) => x.id === 'frei-sleep')!; expect(['klar', 'hinweis']).not.toContain(m.status); if (m.klein) klein++; } expect(klein).toBeGreaterThan(8);
    const kurz = findAll(lang(70, 112, { frei: 9 }), TODAY).list; expect(kurz.some((m) => m.klein)).toBe(false);
  }, 60_000);
  it('sagt, was noch fehlt, statt mit wenigen Tagen zu raten', () => {
    const { list } = findAll(person(9, 12, { bed: -0.9 }), TODAY); expect(list.every((m) => m.status === 'wenig')).toBe(true);
    const m = list.find((x) => x.id === 'bed-sleep-0')!; expect([m.n, m.need]).toEqual([12, 8]); expect(findAll(defaults(TODAY), TODAY).list.every((x) => x.status === 'wenig' && x.n === 0)).toBe(true);
  });
  it('rechnet mit Tagen, an denen die Uhr dabei war, und ohne den laufenden Tag', () => {
    const s = person(3, 30); s.steps['2026-12-20'] = 204; const t = table(s, TODAY); expect(t.days).toHaveLength(30); expect(t.v.steps[t.days.indexOf('2026-12-20')]).toBeNull(); expect(t.v.steps[29]).toBeNull(); expect(t.v.bed[29]).not.toBeNull(); expect(t.v.dkg[29]).toBeNull();
  });
  it('macht die Gegenprobe: Liegt der Unterschied nur an den wachen Stunden, steht das dabei', () => {
    const probe = (seed: number, echt: number) => {
      const { n: N } = dice(seed), s = defaults(TODAY);
      for (let i = 0; i < 112; i++) { const day = addDays(TODAY, i - 111), D = parseDay(day), min = Math.max(60, Math.round(360 + 110 * N())), at = (m: number) => new Date(D.getFullYear(), D.getMonth(), D.getDate(), 0, Math.round(m)).toISOString(); s.sleep.push({ bed: at(480 - min), wake: at(480), min, src: 'garmin' }); s.steps[day] = Math.max(1100, Math.round(9 * (1440 - min) * (1 + 0.12 * N()) - echt * (min - 360))); }
      return pair(table(hydrate(s, TODAY), TODAY), 'sleep', 'steps', 0);
    };
    const nur = Array.from({ length: 20 }, (_, k) => probe(101 + k * 7919, 0)), mehr = Array.from({ length: 20 }, (_, k) => probe(101 + k * 7919, 12));
    expect(nur.filter((m) => m.p < 0.01 && m.r < 0 && m.note?.startsWith('Gegenprobe')).length).toBeGreaterThanOrEqual(17); expect(mehr.filter((m) => m.p < 0.01 && !m.note)).toHaveLength(20);
  });
  it('baut verständliche Sätze', () => {
    expect(satz('steps', 'bed', natural('steps', 'bed'), -0.4)).toBe('Je mehr Schritte du gehst, desto früher schläfst du in der Nacht danach ein.');
    expect(satz('sleep', 'steps', 0, 0.3)).toBe('Je länger du schläfst, desto mehr Schritte gehst du am Tag danach.'); expect(satz('sweet', 'dkg', 0, 0.3)).toBe('Je mehr Süßes du isst, desto schwerer bist du am nächsten Morgen.');
    expect([about('2026-12-02'), about('2026-11-15'), about('2026-10-28')]).toEqual(['Anfang Dezember', 'Mitte November', 'Ende Oktober']);
  });
  it('Drittel und Wochentage für die Bilder', () => {
    const t = table(person(21, 112, { bed: -0.6, frei: 90 }), TODAY), th = thirds(dots(t, 'bed', 'sleep', 0))!; expect(th[0]!.y).toBeGreaterThan(th[2]!.y); expect(th.reduce((a, q) => a + q.n, 0)).toBe(dots(t, 'bed', 'sleep', 0).length);
    expect(weekdays(t, 'wake').filter((w) => w.auffallend).map((w) => w.d)).toEqual([6, 0]); expect(weekdays(t, 'steps').some((w) => w.auffallend)).toBe(false);
  });
  it('nimmt nachgereichte Schritte an, ohne neuere zu verlieren', () => {
    const s = person(5, 10), n = applyPatch(s, { steps: { '2026-09-09': 8500 } }, TODAY); expect(n.steps['2026-09-09']).toBe(8500); expect(n.steps['2026-12-29']).toBe(s.steps['2026-12-29']); expect(n.muster).toEqual({ seen: [], charts: [] });
  });
});
