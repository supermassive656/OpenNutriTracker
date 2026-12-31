import { describe, expect, it } from 'vitest';
import type { Sleep, State } from '../src/core/state';
import { defaults, hydrate } from '../src/core/state';
import { addDays, daysBetween } from '../src/core/time';
import { JAHR, NACH, VOR, rueckSatz, rueckblick, vorJahren } from '../src/core/rueckblick';
import { eigen, zielBett } from '../src/core/kurs';
import { nights } from '../src/core/sleep';
import { median, mitte, theilSen } from '../src/core/stats';
import { ende, findAll, table } from '../src/core/muster';

const HEUTE = '2027-01-04', iso = (day: string, min: number) => new Date(Date.parse(`${addDays(day, -1)}T18:00:00`) + min * 60_000).toISOString();
/** Nächte über Jahre, `spaet` sagt je Tag die Einschlafzeit in Minuten seit 18 Uhr. `null`: keine Uhr am Arm. */
const naechte = (von: string, bis: string, spaet: (day: string) => number | null): Sleep[] => Array.from({ length: daysBetween(von, bis) + 1 }, (_, i) => addDays(von, i)).flatMap((d, i) => { const b = spaet(d); return b == null ? [] : [{ bed: iso(d, b + ((i * 37) % 41) - 20), wake: iso(d, b + 440 + ((i * 53) % 61)), min: 420, src: 'garmin' as const }]; });
const base = (sleep: Sleep[], o: Partial<State> = {}): State => { const d = defaults(HEUTE); return hydrate({ ...d, ready: true, plan: { ...d.plan, wake: { ...d.plan.wake, goal: '07:30' } }, sleep, ...o }, HEUTE); };
/** Jeden Winter spät bis Mitte Februar, sonst gegen Mitternacht. */
const winter = (d: string) => { const m = +d.slice(5, 7), t = +d.slice(8); return m === 12 || m === 1 || (m === 2 && t < 15) ? 540 : 360; };

describe('Die Jahre davor', () => {
  const s = base(naechte('2024-10-01', HEUTE, winter)), r = rueckblick(s, HEUTE)!;
  it('legt dieselben Wochen übereinander und sagt, wann es damals besser wurde', () => {
    expect(r.zuege.map((z) => z.jahre)).toEqual([1, 2]); expect(r.tage[0]).toBe(-VOR); expect(r.tage.at(-1)).toBe(NACH); expect(r.ziel).toBe(zielBett(s.plan) + 60);
    for (const z of r.zuege) { expect(Math.abs(z.damals - 540)).toBeLessThan(12); expect(z.zurueck!.tage).toBeGreaterThan(38); expect(z.zurueck!.tage).toBeLessThan(52); expect(Math.abs(z.zurueck!.um - 360)).toBeLessThan(25); }
    expect(rueckSatz(r)).toMatch(/^Das hattest du schon: vor einem Jahr 0[23]:\d[05], (sechs|sieben) Wochen später (23:5\d|00:[01]\d)\. Vor zwei Jahren 0[23]:\d[05], (sechs|sieben) Wochen später \d\d:\d[05]\.$/);
  });
  it('zeigt für die Zukunft nur, was damals kam', () => { r.tage.forEach((d, i) => { if (d > 0) expect(r.jetzt[i]).toBeNull(); else expect(r.jetzt[i]).not.toBeNull(); }); expect(r.zuege[0]!.punkte.every((v) => v != null)).toBe(true); });
  it('behauptet nichts, wenn es damals nicht spät war oder nicht besser wurde', () => {
    const nie = rueckblick(base(naechte('2025-06-01', HEUTE, (d) => (d >= '2026-12-01' ? 560 : 350))), HEUTE)!; expect(nie.zuege[0]!.zurueck).toBeNull(); expect(rueckSatz(nie)).toBeNull();
    const immer = rueckblick(base(naechte('2025-06-01', HEUTE, () => 560)), HEUTE)!; expect(immer.zuege[0]!.zurueck).toBeNull(); expect(rueckSatz(immer)).toBeNull();
    const kurz = rueckblick(base(naechte('2025-06-01', HEUTE, (d) => (d >= '2026-02-01' && d < '2026-02-09' ? 340 : 560))), HEUTE)!; expect(kurz.zuege[0]!.zurueck).toBeNull(); // eine gute Woche ist noch keine Rückkehr
  });
  it('schweigt, wenn es gerade gar nicht spät ist', () => { const jetztGut = rueckblick(base(naechte('2024-10-01', HEUTE, (d) => (d >= '2026-12-01' ? 330 : winter(d)))), HEUTE)!; expect(jetztGut.zuege[0]!.zurueck).not.toBeNull(); expect(rueckSatz(jetztGut)).toBeNull(); });
  it('braucht die Jahre davor und kommt mit Lücken zurecht', () => {
    expect(rueckblick(base([]), HEUTE)).toBeNull(); expect(rueckblick(base(naechte('2026-09-01', HEUTE, winter)), HEUTE)).toBeNull();
    const luecke = rueckblick(base(naechte('2024-10-01', HEUTE, (d) => (d >= '2025-12-20' && d <= '2026-01-20' ? null : winter(d)))), HEUTE)!; expect(luecke.zuege.map((z) => z.jahre)).toEqual([2]); // ohne Nächte zum selben Datum kein Vergleich
    const spaet = rueckblick(base(naechte('2025-02-01', HEUTE, winter)), HEUTE)!; expect(spaet.zuege.map((z) => z.jahre)).toEqual([1]);
  });
  it('vergleicht Wochentage mit Wochentagen', () => { expect(JAHR % 7).toBe(0); expect(vorJahren(1)).toBe('vor einem Jahr'); expect(vorJahren(3)).toBe('vor drei Jahren'); });
});

describe('Eigener Beleg zum Hebel', () => {
  const f = (o = {}) => [{ id: 'wake-bed-1', status: 'klar', r: 0.17, n: 872, je: 14.2, ...o }], k = { id: 'rhythmus' as const, hebel: 'morgen' };
  it('steht nur da, wenn er sicher ist und etwas ausmacht', () => {
    expect(eigen(k, f())).toBe('Bei dir gemessen: Eine Stunde früher auf heißt am selben Abend 14 Min früher eingeschlafen (872 Tage).');
    expect(eigen(k, f({ status: 'hinweis' }))).toBeNull(); expect(eigen(k, f({ je: 3 }))).toBeNull(); expect(eigen(k, f({ r: -0.2 }))).toBeNull(); expect(eigen(k, [])).toBeNull(); expect(eigen({ ...k, hebel: 'abend' }, f())).toBeNull();
  });
});

describe('Drei Jahre Daten', () => {
  it('lassen die Seite schnell und richtig bleiben', () => {
    const s = base(naechte('2024-02-01', HEUTE, winter)), t = performance.now(); for (let i = 0; i < 200; i++) nights(s.sleep, HEUTE, 14); expect((performance.now() - t) / 200).toBeLessThan(20);
    const kurz = base(naechte(addDays(HEUTE, -20), HEUTE, winter)), a = nights(s.sleep, HEUTE, 14), b = nights(kurz.sleep, HEUTE, 14); expect(a.map((q) => q?.day)).toEqual(b.map((q) => q?.day)); expect(a.every(Boolean)).toBe(true);
    expect(nights(s.sleep, '2025-01-10', 7).every(Boolean)).toBe(true); expect(nights(s.sleep, '2024-02-05', 14).filter(Boolean)).toHaveLength(5);
  });
  it('rechnen die Steigung genau, ohne alles zu sortieren', () => {
    let z = 11; const u = () => (z = (z * 48271) % 2147483647) / 2147483647, x = Array.from({ length: 900 }, () => u() * 200), y = x.map((v) => v * 0.25 + (u() + u() + u() - 1.5) * 120);
    const m: number[] = []; for (let i = 0; i < 900; i++) for (let j = i + 1; j < 900; j++) m.push((y[j]! - y[i]!) / (x[j]! - x[i]!)); const t = performance.now(), a = theilSen(x, y); expect(performance.now() - t).toBeLessThan(1500); expect(a).toBeCloseTo(median(m), 12);
    for (let n = 1; n < 60; n++) { const q = Array.from({ length: n }, () => Math.round(u() * 9)); expect(mitte(Float64Array.from(q))).toBe(median(q)); } expect(theilSen([3, 3], [1, 2])).toBe(0);
  });
  it('lassen sich auf das Ende kürzen', () => { const s = base(naechte('2024-02-01', HEUTE, winter)), t = table(s, HEUTE), e = ende(t, 119); expect(t.days.length).toBeGreaterThan(1000); expect(e.days).toHaveLength(119); expect(e.days.at(-1)).toBe(HEUTE); expect(e.v.bed).toEqual(t.v.bed.slice(-119)); expect(ende(e, 500)).toBe(e); expect(findAll(s, HEUTE).t.days.length).toBe(t.days.length); });
});
