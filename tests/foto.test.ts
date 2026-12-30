import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KLAR, stimmung } from '../src/core/stimmung';
import type { Album, Bild } from '../src/core/stimmung';
import { wach, wetter } from '../src/core/wetter';
import { jahreszeit, wahl } from '../src/core/jahr';
import type { Jahr, Lauf, Saison } from '../src/core/jahr';
import { blickmatrix, lies, ort, schnuppen, sternzeit } from '../src/core/sterne';
import { BRENNT, PLAETZE, STEIGT, raketen, silvester } from '../src/core/silvester';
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

const bild = (n: number, text: number[], f = 0.5): Bild => ({ datei: 'd', himmel: 'h', farben: [[f, f, f], [f, f, f], [f, f, f]], text, nacht: n, gold: 0, frei: '' });
const L = (ab: number, ...k: [number, string[]][]): Lauf => ({ ab, frueh: k, spaet: k });
const AL: Album = {
  bilder: { nacht: bild(1, [0.002, 0.004, 0.01, 0.02], 0.005), abend: bild(0.45, [0.12, 0.15, 0.17, 0.19], 0.2), abend2: bild(0.45, [0.1, 0.1, 0.1, 0.1], 0.2), tag: bild(0, [0.3, 0.4, 0.5, 0.6]), grau: bild(0.1, [0.35, 0.4, 0.4, 0.4]) },
  saisons: [{ id: 'winter', laeufe: [L(0, [-8, ['nacht']], [-2, ['abend', 'abend2']], [6, ['tag']]), L(0.6, [-8, ['nacht']], [0, ['grau']])] }, { id: 'sommer', laeufe: [L(0, [-8, ['nacht']], [6, ['tag']])] }], jahr: [['winter', '12-01'], ['sommer', '06-01']],
};
describe('Licht nach der Sonne', () => {
  it('Nacht dunkel mit Sternen und heller Schrift, Tag ohne Sterne mit dunkler Schrift', () => {
    const n = stimmung(AL, um('23:00'), KLAR), t = stimmung(AL, um('12:30'), KLAR);
    expect(n).toMatchObject({ dunkel: 1, hell: false, moewen: 0 }); expect(n.sterne).toBeGreaterThan(0.9); expect(n.schnuppen).toBeGreaterThan(0.5); expect(t).toMatchObject({ dunkel: 0, sterne: 0, schnuppen: 0, hell: true, moewen: 1 });
  });
  it('über den ganzen Tag ohne Sprünge', () => {
    let v = stimmung(AL, um('00:40'), KLAR);
    for (let m = 42; m < 1440; m += 2) { const s = stimmung(AL, new Date(um('00:00').getTime() + m * 60_000), KLAR); for (const k of ['oben', 'mitte', 'unten'] as const) expect(Math.abs(lum(s[k]) - lum(v[k])), `${k} bei ${m}`).toBeLessThan(0.03); expect(Math.abs(s.dunkel - v.dunkel)).toBeLessThan(0.1); v = s; }
  });
  it('die Schrift hat immer genug Kontrast', () => { for (let m = 0; m < 1440; m += 5) { const s = stimmung(AL, new Date(um('00:00').getTime() + m * 60_000), KLAR), a = AL.bilder[s.wahl.a]!, b = AL.bilder[s.wahl.b]!; for (let i = 0; i < 4; i++) { const x = a.text[i]! * (1 - s.wahl.mix) + b.text[i]! * s.wahl.mix; expect(s.hell ? (x + 0.05) / 0.067 : 0.95 / (x + 0.05), `${m} Minuten, Stelle ${i}`).toBeGreaterThan(3); } } });
  it('alle Werte bleiben endlich und nicht negativ, bei jedem Wetter', () => {
    for (const w of [KLAR, { ...KLAR, nebel: 1, wolken: 1 }, { ...KLAR, regen: 1, wolken: 1 }, { ...KLAR, schnee: 1 }]) for (let e = -40; e <= 65; e += 2.5) for (const f of [true, false]) {
      const s = stimmung(AL, um('12:00'), w, e, f); for (const [k, x] of Object.entries(s)) if (typeof x === 'number' && k !== 'elev') { expect(Number.isFinite(x), k).toBe(true); expect(x, k).toBeGreaterThanOrEqual(0); }
    }
  });
  it('Regen und Schnee holen den grauen Himmel, Nebel und Regen löschen die Sterne', () => { expect(stimmung(AL, um('12:30'), { ...KLAR, regen: 0.6 }).wahl.a).toBe('grau'); expect(stimmung(AL, um('12:30'), { ...KLAR, schnee: 0.6 }).wahl.a).toBe('grau'); expect(stimmung(AL, um('23:00'), { ...KLAR, regen: 1 }).sterne).toBe(0); });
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

describe('Jahreszeiten und Keyframes', () => {
  const J: Jahr = [['winter', '12-01'], ['fruehling', '03-15'], ['sommer', '06-01'], ['herbst', '09-20']];
  it('richtige Jahreszeit am Tag, auch über Neujahr, Wechsel am Stichtag', () => { for (const [d, id] of [['2026-12-30', 'winter'], ['2027-01-10', 'winter'], ['2027-03-14', 'winter'], ['2027-03-15', 'fruehling'], ['2027-07-01', 'sommer'], ['2027-10-30', 'herbst']] as const) expect(jahreszeit(J, new Date(`${d}T12:00:00`))).toBe(id); expect(jahreszeit([['schnee', '05-01']], new Date('2027-01-01T12:00:00'))).toBe('schnee'); });
  const S: Saison[] = [{ id: 'winter', laeufe: [{ ab: 0, frueh: [[-8, ['n1', 'n2']], [0, ['m']], [8, ['t']]], spaet: [[-8, ['n1', 'n2']], [-2, ['a1', 'a2', 'a3']], [8, ['t']]] }] }], w = (t: string, e: number, frueh: boolean) => wahl(S, [['winter', '12-01']], new Date(t), e, 0, frueh);
  it('auf dem Keyframe genau das Bild, dazwischen beide', () => { expect(w('2027-01-10T08:30', 0, true)).toEqual({ a: 'm', b: 't', mix: 0 }); expect(w('2027-01-10T09:00', 4, true)).toEqual({ a: 'm', b: 't', mix: 0.5 }); expect(w('2027-01-10T12:00', 15, true)).toEqual({ a: 't', b: 't', mix: 0 }); });
  it('jeden Abend ein anderes Bild als am Abend davor', () => { let v = ''; for (let i = 1; i < 30; i++) { const x = w(`2027-01-${String(i).padStart(2, '0')}T17:00`, -2, false).a; expect(x).not.toBe(v); v = x; } });
  it('die Nacht behält ihr Bild über Mitternacht bis zum Morgen', () => { const a = w('2027-01-10T23:00', -40, false).a; expect(w('2027-01-11T00:20', -50, false).a).toBe(a); expect(w('2027-01-11T01:00', -50, true).a).toBe(a); expect(w('2027-01-11T23:00', -40, false).a).not.toBe(a); });
});

describe('Der echte Sternenhimmel', () => {
  const alt = (y: number) => 2 * Math.atan(y * Math.PI / 360) * 180 / Math.PI, hoehe = (t: string, ra: number, de: number) => { const p = ort(blickmatrix(new Date(t), 0, 50, 10), ra, de)!; return [p[0], alt(p[1])] as const; };
  it('Mitte Januar um 22:45 steht Beteigeuze im Süden, 47 Grad hoch, Sirius links darunter', () => { const [x, h] = hoehe('2027-01-14T22:45:00+01:00', 88.8, 7.4), [sx, sh] = hoehe('2027-01-14T22:45:00+01:00', 101.3, -16.7); expect(Math.abs(x)).toBeLessThan(5); expect(h).toBeCloseTo(47.4, 0); expect(sx).toBeLessThan(-8); expect(sh).toBeGreaterThan(20); expect(sh).toBeLessThan(24); });
  it('Sterne wandern nach rechts, also nach Westen', () => expect(hoehe('2027-01-14T23:45:00+01:00', 88.8, 7.4)[0]).toBeGreaterThan(10));
  it('Sternzeit läuft vier Minuten am Tag vor', () => { const a = sternzeit(new Date('2027-01-14T22:00:00Z'), 10), b = sternzeit(new Date('2027-01-15T21:56:04Z'), 10); expect(Math.abs(a - b)).toBeLessThan(0.05); });
  it('liest die Sterndatei', () => { const b = new ArrayBuffer(6), v = new DataView(b); v.setUint16(0, 0, true); v.setInt16(2, 32767, true); v.setUint8(4, 50); v.setUint8(5, 40); const s = lies(b); expect(s.n).toBe(1); expect([...s.daten].map((x) => Math.round(x * 100) / 100)).toEqual([0, 0, 1, 0, 0]); });
  it('in den Nächten der Perseiden fallen mehr Sternschnuppen', () => expect(schnuppen(new Date('2027-08-12T23:00'))).toBeGreaterThan(5 * schnuppen(new Date('2027-07-15T23:00'))));
});

describe('Bilder aus dem privaten Repo', () => {
  const cfg = { repo: 'a/b', token: 't' }, antwort = (j: unknown, status = 200) => ({ ok: status < 300, status, json: async () => j }) as Response;
  it('listet Dateien und holt den Inhalt', async () => {
    const f = vi.fn(async (u: RequestInfo | URL) => (String(u).endsWith('/contents/bilder') ? antwort([{ name: 'paket.json', sha: 'x1', type: 'file' }, { name: 'alt', sha: 'x2', type: 'dir' }]) : antwort({ content: 'QUJD\nRA==' })));
    expect(await ordner(cfg, 'bilder', f as unknown as typeof fetch)).toEqual([{ name: 'paket.json', sha: 'x1' }]); expect(await blob(cfg, 'x1', f as unknown as typeof fetch)).toBe('QUJDRA=='); expect(String(f.mock.calls[1]![0])).toBe('https://api.github.com/repos/a/b/git/blobs/x1');
  });
  it('kein Ordner ist kein Fehler', async () => expect(await ordner(cfg, 'bilder', (async () => antwort({}, 404)) as unknown as typeof fetch)).toEqual([]));
});

describe('Silvester', () => {
  const am = (j: number, m: number, t: number, h: number, min = 0) => silvester(new Date(j, m - 1, t, h, min));
  it('nur in dieser einen Nacht', () => { for (const x of [am(2026, 12, 30, 23, 59), am(2026, 12, 31, 12), am(2027, 1, 1, 3, 30), am(2027, 1, 1, 18), am(2027, 1, 2, 0, 5), am(2027, 7, 1, 0, 5)]) expect(x).toBe(0); });
  it('abends einzelne Raketen, nach zwölf alles, gegen drei ist Ruhe', () => {
    expect(am(2026, 12, 31, 19)).toBeGreaterThan(0); expect(am(2026, 12, 31, 19)).toBeLessThan(0.1); expect(am(2026, 12, 31, 23, 59)).toBeGreaterThan(am(2026, 12, 31, 22)); expect(am(2027, 1, 1, 0, 1)).toBe(1); expect(am(2027, 1, 1, 1)).toBeLessThan(0.6); expect(am(2027, 1, 1, 2, 55)).toBeLessThan(0.02);
  });
  it('Raketen bleiben im Bild, die großen neben der Uhr, und keine springt', () => {
    expect(raketen(50, 0)).toEqual([]); let n = 0, wenig = 0;
    for (let z = 30; z < 330; z += 0.5) {
      const r = raketen(z, 1), spaeter = raketen(z + 0.04, 1); n += r.length; wenig += raketen(z, 0.05).length; expect(r.length).toBeLessThanOrEqual(PLAETZE);
      for (const x of r) { expect(x.t).toBeGreaterThanOrEqual(-STEIGT); expect(x.t).toBeLessThanOrEqual(BRENNT); expect(Math.abs(x.x)).toBeLessThan(0.65); if (x.r > 0.13) expect(x.x).toBeGreaterThan(0); if (x.t < BRENNT - 0.05) expect(spaeter.some((y) => y.x === x.x && y.y === x.y && Math.abs(y.t - x.t - 0.04) < 1e-6)).toBe(true); }
    }
    expect(n / 600).toBeGreaterThan(8); expect(wenig / 600).toBeLessThan(1.2); expect(wenig).toBeGreaterThan(0);
  });
});
