import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KLAR, stimmung } from '../src/core/stimmung';
import { wach, wetter } from '../src/core/wetter';
import { jahreszeit, nachtanteil, wahl } from '../src/core/jahr';
import type { Jahr, Saison } from '../src/core/jahr';
import { fenster } from '../src/core/trend';
import { defaults } from '../src/core/state';
import type { State } from '../src/core/state';
import { blob, ordner } from '../src/core/sync';

const lum = (c: readonly number[]) => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
const um = (h: string, tag = '2026-12-30') => new Date(`${tag}T${h}:00+01:00`);

describe('Fenster im Foto', () => {
  it('ein Fenster ist 100 Gramm, solange genug da sind', () => {
    const f = fenster(95, 80, 93.44, null, 258); expect(f.n).toBe(150); expect(f.per).toBeCloseTo(0.1, 6); expect(f.an).toBe(15);
  });
  it('reichen die Fenster nicht, wird jedes etwas schwerer, und am Ziel sind alle an', () => {
    const f = fenster(120, 80, 100, null, 258); expect(f.n).toBe(258); expect(f.per).toBeCloseTo(40 / 258, 6); expect(f.an).toBe(129); expect(fenster(120, 80, 80, null, 258).an).toBe(258);
  });
  it('kein Rundungsfehler an der Grenze, nie weniger als null, nie mehr als alle', () => {
    expect(fenster(95, 80, 94.9, null, 258).an).toBe(1); expect(fenster(95, 80, 96, null, 258).an).toBe(0); expect(fenster(95, 80, 70, null, 258).an).toBe(150); expect(fenster(95, 80, null, null, 258).an).toBe(0);
    expect(fenster(95, 80, 94, 92, 258).beste).toBe(30);
  });
});

describe('Licht nach der Sonne', () => {
  it('Nacht dunkel mit Sternen und Laternen, Tag hell ohne', () => {
    const n = stimmung(um('23:00'), KLAR), t = stimmung(um('12:30'), KLAR);
    expect(lum(n.oben)).toBeLessThan(0.01); expect(n.sterne).toBeGreaterThan(0.8); expect(n.lampen).toBe(1); expect(n.dunkel).toBe(1);
    expect(lum(t.oben)).toBeGreaterThan(0.2); expect(t.sterne).toBe(0); expect(t.lampen).toBe(0); expect(t.dunkel).toBe(0); expect(lum(t.land)).toBeGreaterThan(0.6);
  });
  it('über den ganzen Tag ohne Sprünge', () => {
    let v = stimmung(um('00:00'), KLAR);
    for (let m = 2; m < 1440; m += 2) { const s = stimmung(new Date(um('00:00').getTime() + m * 60_000), KLAR); for (const k of ['oben', 'mitte', 'unten', 'land'] as const) expect(Math.abs(lum(s[k]) - lum(v[k])), `${k} bei ${m}`).toBeLessThan(0.03); v = s; }
  });
  it('alle Werte bleiben endlich und nicht negativ, bei jedem Wetter', () => {
    for (const w of [KLAR, { ...KLAR, nebel: 1, wolken: 1 }, { ...KLAR, regen: 1, wolken: 1 }, { ...KLAR, schnee: 1 }]) for (let e = -40; e <= 65; e += 2.5) for (const f of [true, false]) {
      const s = stimmung(um('12:00'), w, e, f); for (const x of Object.values(s).flat()) { expect(Number.isFinite(x)).toBe(true); expect(x as number === s.elev ? 0 : (x as number)).toBeGreaterThanOrEqual(0); }
    }
  });
});

describe('Wetter aus dem Tag', () => {
  let s: State;
  const T = '2026-12-30', schlaf = (h: number) => [{ bed: `2026-12-30T0${1}:00:00+01:00`, wake: new Date(Date.parse('2026-12-30T01:00:00+01:00') + h * 36e5).toISOString(), min: h * 60, src: 'garmin' as const }];
  beforeEach(() => { s = defaults(T); s.modules.schlaf = true; s.weights = []; });
  it('kurze Nacht: vormittags Nebel, nachmittags weg', () => {
    s.sleep = schlaf(5); expect(wetter(s, um('09:30')).nebel).toBeGreaterThan(0.5); expect(wetter(s, um('17:00')).nebel).toBe(0); expect(wetter(s, um('17:00')).gruende[0]!.wort).toBe('Der Nebel ist weg');
    s.sleep = schlaf(8); expect(wetter(s, um('09:30')).nebel).toBe(0); expect(wetter(s, um('09:30')).gruende[0]!.wort).toBe('Klare Luft');
  });
  it('Sprung auf der Waage: im Winter Schnee, sonst Regen, kleine Schwankung nichts', () => {
    const w = (d: string, kg: number) => ({ t: `${d}T07:30:00Z`, kg, src: 'waage' as const });
    s.weights = [w('2026-12-27', 100), w('2026-12-28', 100.1), w('2026-12-29', 99.9), w(T, 101.1)]; const a = wetter(s, um('12:00')); expect(a.schnee).toBeGreaterThan(0.4); expect(a.regen).toBe(0); expect(a.gruende.find((g) => g.id === 'wasser')!.text).toMatch(/Wasser/);
    s.weights[3]!.kg = 100.2; expect(wetter(s, um('12:00')).schnee).toBe(0);
    s.weights = [w('2026-06-07', 100), w('2026-06-08', 100.1), w('2026-06-09', 99.9), w('2026-06-10', 101.1)]; const b = wetter(s, um('12:00', '2026-06-10')); expect(b.regen).toBeGreaterThan(0.4); expect(b.schnee).toBe(0);
  });
  it('mehr Schritte, mehr Wind; vormittags zählt gestern', () => {
    s.steps = { '2026-12-29': 9000, [T]: 400 }; const f = wetter(s, um('09:00')); expect(f.wind).toBeGreaterThan(0.7); expect(f.gruende.find((g) => g.id === 'wind')!.text).toMatch(/gestern/); expect(wetter(s, um('15:00')).wind).toBeLessThan(0.2);
  });
  it('ohne Daten: ruhiges Wetter, keine erfundenen Gründe', () => { const x = wetter(s, um('12:00')); expect(x.nebel + x.regen + x.schnee).toBe(0); expect(x.gruende.map((g) => g.id)).toEqual(['wolken']); });
  it('Nachbarn gehen nachts schlafen', () => { expect(wach(20, 1)).toBeGreaterThan(wach(23.5, 1)); expect(wach(23.5, 1)).toBeGreaterThan(wach(2.5, 1)); expect(wach(13, 0)).toBe(0); });
});

describe('Jahreszeiten', () => {
  const J: Jahr = [['winter', '12-01'], ['fruehling', '03-15'], ['sommer', '06-01'], ['herbst', '09-20']];
  it('richtige Platte am Tag, auch über Neujahr', () => { for (const [d, id] of [['2026-12-30', 'winter'], ['2027-01-10', 'winter'], ['2027-04-20', 'fruehling'], ['2027-07-01', 'sommer'], ['2027-10-30', 'herbst']] as const) expect(jahreszeit(J, new Date(`${d}T12:00:00`)).a).toBe(id); });
  it('blendet in den letzten zwölf Tagen ein und springt nicht', () => {
    expect(jahreszeit(J, new Date('2027-05-10T12:00:00')).mix).toBe(0); expect(jahreszeit(J, new Date('2027-05-26T12:00:00'))).toMatchObject({ a: 'fruehling', b: 'sommer' }); expect(jahreszeit(J, new Date('2027-05-26T12:00:00')).mix).toBeCloseTo(0.5, 5); expect(jahreszeit(J, new Date('2027-05-31T12:00:00')).mix).toBeGreaterThan(0.9); expect(jahreszeit(J, new Date('2027-06-01T12:00:00'))).toMatchObject({ a: 'sommer', mix: 0 });
  });
  it('mit nur einem Bild gilt es das ganze Jahr', () => expect(jahreszeit([['schnee', '01-01']], new Date('2027-08-08T12:00:00'))).toEqual({ a: 'schnee', b: 'schnee', mix: 0 }));
});

describe('Tagbild und Nachtbild', () => {
  const bild = (datei: string) => ({ datei, maske: `${datei}-m`, himmel: [] }), J: Jahr = [['winter', '12-01'], ['sommer', '06-01']], P: Saison[] = [{ id: 'winter', tag: bild('wt'), nacht: bild('wn') }, { id: 'sommer', tag: bild('st') }];
  const w = (tag: string, elev: number) => { const x = wahl(P, J, new Date(`${tag}T12:00:00`), elev); return { ...x, a: x.a.datei, b: x.b.datei }; };
  it('der Übergang läuft mit der Sonne, ohne Sprung', () => { expect(nachtanteil(10)).toBe(0); expect(nachtanteil(-1.5)).toBe(0); expect(nachtanteil(-8)).toBe(1); expect(nachtanteil(-40)).toBe(1); for (let e = 5; e > -12; e -= 0.1) expect(Math.abs(nachtanteil(e) - nachtanteil(e - 0.1))).toBeLessThan(0.03); });
  it('am Tag das Tagbild, in der Dämmerung beide, nachts das Nachtbild', () => {
    expect(w('2027-01-10', 12)).toEqual({ a: 'wt', b: 'wt', mix: 0, eigen: [0, 0], lampen: [0, 0] }); expect(w('2027-01-10', -4.75)).toEqual({ a: 'wt', b: 'wn', mix: 0.5, eigen: [0, 1], lampen: [0, 0] }); expect(w('2027-01-10', -20)).toEqual({ a: 'wn', b: 'wn', mix: 0, eigen: [1, 1], lampen: [0, 0] });
  });
  it('ohne Nachtbild wird die Nacht aus dem Tagbild gerechnet, samt Laternen', () => { for (const e of [12, -4, -20]) expect(w('2027-07-10', e)).toEqual({ a: 'st', b: 'st', mix: 0, eigen: [0, 0], lampen: [1, 1] }); });
  it('Wechsel der Jahreszeit nachts: Nachtbild und gerechnete Nacht überblenden', () => { const x = w('2027-05-26', -20); expect(x).toMatchObject({ a: 'wn', b: 'st', eigen: [1, 0], lampen: [0, 1] }); expect(x.mix).toBeCloseTo(0.5, 5); });
});

describe('Bilder aus dem privaten Repo', () => {
  const cfg = { repo: 'a/b', token: 't' }, antwort = (j: unknown, status = 200) => ({ ok: status < 300, status, json: async () => j }) as Response;
  it('listet Dateien und holt den Inhalt', async () => {
    const f = vi.fn(async (u: RequestInfo | URL) => (String(u).endsWith('/contents/bilder') ? antwort([{ name: 'paket.json', sha: 'x1', type: 'file' }, { name: 'alt', sha: 'x2', type: 'dir' }]) : antwort({ content: 'QUJD\nRA==' })));
    expect(await ordner(cfg, 'bilder', f as unknown as typeof fetch)).toEqual([{ name: 'paket.json', sha: 'x1' }]); expect(await blob(cfg, 'x1', f as unknown as typeof fetch)).toBe('QUJDRA=='); expect(String(f.mock.calls[1]![0])).toBe('https://api.github.com/repos/a/b/git/blobs/x1');
  });
  it('kein Ordner ist kein Fehler', async () => expect(await ordner(cfg, 'bilder', (async () => antwort({}, 404)) as unknown as typeof fetch)).toEqual([]));
});
