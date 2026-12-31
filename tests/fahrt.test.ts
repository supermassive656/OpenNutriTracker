import { describe, expect, it } from 'vitest';
import { AN, BELEGE, CAP, ansage, erklaere, fettanteil, gramm, ketone, laternen, lauf, leber, mischung, neuAn, seegang } from '../src/core/fahrt';
import type { Ding, Station } from '../src/core/fahrt';
import { Boot } from '../src/ui/boot';
import type { Lage } from '../src/ui/boot';

const start = new Date(2026, 11, 30, 19, 0), um = (h: number) => new Date(start.getTime() + h * 3_600_000), see = (h: number) => seegang(um(h), h, '12:00');
const ALLE: Ding[] = ['laterne0', 'laterne1', 'laterne2', 'laterne3', 'kessel', 'atem', 'tank', 'ladung', 'essen', 'katze', 'du', 'nachtschicht', 'haus', 'tisch', 'delfin', 'mond'];

describe('Was beim Fasten antreibt', () => {
  it('trifft die Messwerte der Studien', () => {
    expect(leber(4)).toBe(1); expect(leber(15)).toBeCloseTo(251 / 396, 6); expect(leber(CAP)).toBeGreaterThan(0.45); // Rothman 1991: nicht leer
    expect(ketone(21)).toBe(0.5); expect(ketone(12)).toBeCloseTo(0.15, 6); // Deru 2021
    // Andriessen 2023: RQ 0,84 in der ersten Nacht, 0,77 in der zweiten; 133 g am ersten Fastentag
    const rq = (r: number) => (1 - r) / (1 - 0.707); for (const h of [6, 8, 10]) expect(Math.abs(fettanteil(h) - rq(0.84))).toBeLessThan(0.13); expect(fettanteil(24)).toBeLessThanOrEqual(rq(0.77)); expect((gramm(20) - gramm(12)) / 8).toBeCloseTo(133 / 24, 0);
  });
  it('rechnet immer genau eine ganze Portion Energie und gleitet ohne Sprung', () => {
    for (let h = 0; h <= 24; h += 0.1) { const m = mischung(h), n = mischung(h + 0.1); expect(m.essen + m.zucker + m.fett).toBeCloseTo(1, 9); for (const k of ['essen', 'zucker', 'fett'] as const) { expect(m[k]).toBeGreaterThanOrEqual(0); expect(Math.abs(n[k] - m[k])).toBeLessThan(0.06); } expect(gramm(h + 0.1)).toBeGreaterThan(gramm(h)); }
  });
  it('erst Essen, dann Tank, dann Fett', () => { const vorn = (h: number) => Object.entries(mischung(h)).sort((a, b) => b[1] - a[1])[0]![0]; expect([1, 6, 14, 19].map(vorn)).toEqual(['essen', 'zucker', 'fett', 'fett']); });
  it('Hunger kommt in Wellen, ist nachts am höchsten, gegen neun am kleinsten, und nie direkt nach dem Essen', () => {
    let wellen = 0; for (let h = 1; h < 24; h += 0.1) { const v = see(h); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); if (v > see(h - 0.1) && v >= see(h + 0.1) && v > 0.02) wellen++; }
    expect(wellen).toBeGreaterThanOrEqual(5); expect(wellen).toBeLessThanOrEqual(9); for (const h of [0, 1, 2]) expect(see(h)).toBe(0);
    const spitze = (a: number, b: number) => Math.max(...Array.from({ length: 40 }, (_, i) => see(a + ((b - a) * i) / 39))); expect(spitze(4, 7)).toBeGreaterThan(0.6); expect(spitze(12.5, 15.5)).toBeLessThan(0.25);
  });
  it('die Laternen gehen nacheinander an, die Zellpflege nie ganz', () => {
    const ab = [0, 1, 2].map((i) => { for (let h = 0; h <= CAP; h += 0.05) if (laternen(h)[i]! >= AN) return h; return 99; }); expect(ab[0]).toBeGreaterThan(3.5); expect(ab[0]).toBeLessThan(ab[1]!); expect(ab[1]).toBeLessThan(ab[2]!); expect(ab[2]).toBeLessThan(18);
    for (let h = 0; h <= CAP; h++) expect(laternen(h)[3]).toBeLessThanOrEqual(0.5); expect(neuAn(0, 12)).toEqual([0, 1]); expect(neuAn(12, 13)).toEqual([]);
  });
  it('sagt überall etwas Kurzes, und am Ziel ist der Tisch gedeckt', () => {
    const ids = new Set<Station>(); for (let h = 0; h <= 22; h += 0.05) { const a = ansage(h, 16, see(h)); ids.add(a.id); expect(a.titel.length).toBeLessThan(26); expect(a.text.length).toBeLessThan(95); expect(a.titel + a.text).not.toMatch(/undefined|NaN/); }
    expect([...ids]).toEqual(['kai', 'los', 'welle', 'see', 'wechsel', 'fett', 'land', 'da', 'genug']); expect(ansage(15.5, 16, 0).text).toBe('Noch 30 Min, dann ist der Tisch gedeckt.'); expect(lauf(16, 16, 0.9)).toMatchObject({ tisch: 1, hunger: 0, land: 1 }); expect(lauf(1, 13, 0).land).toBe(0);
  });
  it('belohnt nach 20 Stunden nichts mehr', () => { expect(ansage(CAP, 16, 0).text).toMatch(/^20 Stunden reichen/); expect(ansage(30, 20, 0).id).toBe('genug'); });
  it('verspricht bei Autophagie und Kopf nichts', () => {
    expect(BELEGE.find((b) => b.titel === 'Zellpflege')!.sicher).toBe('offen'); for (const d of ['nachtschicht', 'laterne3'] as const) expect(erklaere(d, 19, 0).text).toMatch(/noch niemand gemessen/); expect(erklaere('laterne2', 17, 0).text).toMatch(/so gut wie satt/);
    const alles = BELEGE.map((b) => b.text).join() + ALLE.map((d) => erklaere(d, 17, 0).text).join() + Array.from({ length: 48 }, (_, i) => ansage(i / 2, 20, 0).text).join(); expect(alles).not.toMatch(/entgift|verjüng|heilt|Detox|schärfer als/i);
  });
  it('erklärt jedes Ding zu jeder Stunde und nennt für alles Quellen', () => { for (const d of ALLE) for (const h of [0.5, 5, 11, 15, 19]) for (const g of [0, 0.8]) { const e = erklaere(d, h, g); expect(e.titel.length).toBeGreaterThan(1); expect(e.text.length).toBeLessThan(140); } expect(BELEGE.every((b) => b.quellen.length > 0 && b.quellen.every((q) => q.url.startsWith('https://')))).toBe(true); });
});

const lage = (h: number, mehr: Partial<Lage> = {}): Lage => ({ ...lauf(h, 16, see(h)), h, zeit: 50 + h, elev: -20, frueh: true, mond: Math.min(1, h / 16), wind: 0.3, nebel: 0, regen: 0, schnee: 0, wolken: 0.3, fenster: 0.4, schlaf: false, los: 0.4, sommer: false, feuer: 0, ...mehr });
const bild = (z: Lage, w = 157, h = 63, y0 = 41) => { const b = new Boot(w, h, y0); b.male(z); return b; };
/** Mittlere Helligkeit in einem Feld der vorderen Ebene */
const hell = (b: Boot, x0: number, a: number, x1: number, c: number) => { let s = 0, n = 0; for (let y = a; y <= c; y++) for (let x = x0; x <= x1; x++) { const i = (y * b.w + x) * 4; if (b.vorn[i + 3]) { s += b.vorn[i]! + b.vorn[i + 1]! + b.vorn[i + 2]!; n++; } } return s / Math.max(1, n) / 3; };

describe('Das Boot', () => {
  it('ist in jeder Lage vollständig gemalt, auch bei Nebel, Regen, Schnee, Tag und Feuerwerk', () => {
    for (const z of [lage(0), lage(5), lage(12, { elev: 20 }), lage(15.4), lage(16.5), lage(9, { nebel: 0.8 }), lage(9, { regen: 1, wolken: 1 }), lage(9, { schnee: 1 }), lage(5, { feuer: 1 }), lage(7, { schlaf: true, sommer: true }), lage(3, { mond: null })]) for (const [w, h, y] of [[157, 63, 41], [140, 124, 77], [210, 63, 41]] as const) {
      const b = bild(z, w, h, y); for (let i = 3; i < b.hinten.length; i += 4) if (b.hinten[i] !== 255) throw new Error('Loch hinten'); let n = 0; for (let i = 3; i < b.vorn.length; i += 4) if (b.vorn[i]) n++; expect(n / (w * h)).toBeGreaterThan(0.4); expect(n / (w * h)).toBeLessThan(0.98);
    }
  });
  it('hell ist, woher die Energie kommt: erst der Tank, dann der Laderaum', () => { const x = 78 - 50, laden = (h: number) => hell(bild(lage(h)), x + 68, 42, x + 76, 49), tank = (h: number) => hell(bild(lage(h)), x + 38, 44, x + 42, 48); expect(laden(14)).toBeGreaterThan(laden(2) * 1.6); expect(tank(6)).toBeGreaterThan(tank(1)); });
  it('die Ladung wird Block für Block weniger', () => { const gold = (h: number) => { const b = bild(lage(h, { zeit: 50 })); let n = 0; for (let y = 38; y < 53; y++) for (let x = 77; x < 108; x++) { const i = (y * 157 + x) * 4; if (b.vorn[i]! > 200 && b.vorn[i + 1]! > 110 && b.vorn[i + 2]! < 150) n++; } return n; }; expect(gold(10)).toBeGreaterThan(gold(13)); expect(gold(13)).toBeGreaterThan(gold(16) + 5); });
  it('findet beim Antippen die Dinge an ihrem Platz', () => { const b = bild(lage(12)), x = 28; expect(b.was(x + 22, 46)).toBe('kessel'); expect(b.was(x + 40, 45)).toBe('tank'); expect(b.was(x + 70, 46)).toBe('ladung'); expect(b.was(x + 34, 24)).toBe('du'); expect(b.was(x + 34, 13)).toBe('katze'); expect(b.was(x + 17, 18)).toBe('atem'); expect(b.was(3, 60)).toBe(null); expect(bild(lage(1)).was(x + 65, 30)).toBe('essen'); expect(bild(lage(17)).was(142, 27)).toBe('tisch'); });
  it('dieselbe Lage ergibt dasselbe Bild', () => { const a = bild(lage(11)), b = bild(lage(11)); expect(Buffer.compare(Buffer.from(a.vorn), Buffer.from(b.vorn))).toBe(0); });
});
