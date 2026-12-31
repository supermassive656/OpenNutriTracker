// Die Überfahrt als Pixelbild: ein kleines, aufgeschnittenes Boot, das nachts seine eigene Ladung verheizt.
// Reine Rechnung ohne Leinwand und ohne Uhr: Aus einer Lage wird ein Bild. So lässt es sich prüfen und filmen.
// Maße in Bildpunkten. u zählt vom Heck zum Bug (0 bis 100), v von der Wasserlinie (negativ = darüber).

import type { Ding, Lauf, Mischung } from '../core/fahrt';
import { raketen } from '../core/silvester';

/** Körper, Himmel und Wetter in einem Augenblick */
export interface Lage extends Lauf {
  /** laufende Sekunden, nur für Bewegung, und Stunden seit dem letzten Bissen */
  zeit: number; h: number;
  /** Sonne in Grad, morgens oder abends, Mond 0 bis 1 oder null */
  elev: number; frueh: boolean; mond: number | null;
  wind: number; nebel: number; regen: number; schnee: number; wolken: number;
  /** Anteil der Fenster, die an Land leuchten */
  fenster: number;
  schlaf: boolean;
  /** Zufall je Fahrt, damit jede Nacht andere Begegnungen hat; Meeresleuchten im Sommer; Feuerwerk an Silvester */
  los: number; sommer: boolean; feuer: number;
  /** Route am unteren Rand: Mischung über die Strecke, wo das Boot ist und wo man gerade hinschaut (0 bis 1) */
  route?: { strecke: readonly Mischung[]; ort: number; blick: number | null };
  /** Was gerade erklärt wird, bleibt hell, der Rest tritt zurück. k: 0 bis 1 */
  fokus?: { d: Ding; k: number };
}

type F = readonly [number, number, number];
const lin = (h: string): F => { const n = parseInt(h.slice(1), 16); return [((n >> 16) / 255) ** 2, (((n >> 8) & 255) / 255) ** 2, ((n & 255) / 255) ** 2]; };
const mi = (a: F, b: F, t: number): F => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mal = (a: F, k: number): F => [a[0] * k, a[1] * k, a[2] * k];
const kl = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const sm = (a: number, b: number, x: number) => { const t = kl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const fr = (x: number) => x - Math.floor(x);
const ha = (a: number, b = 0) => { let x = Math.imul((a | 0) ^ Math.imul(b | 0, 0x27d4eb2d) ^ 0x5bd1e995, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const rausch = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), a = fr(x), b = fr(y), u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (ha(i, j) * (1 - u) + ha(i + 1, j) * u) * (1 - v) + (ha(i, j + 1) * (1 - u) + ha(i + 1, j + 1) * u) * v; };

// --- Himmel: von oben bis zum Horizont, nach Sonnenhöhe -----------------------
const HIMMEL: [number, F[]][] = ([
  [-14, ['#070b1d', '#0b1331', '#122046', '#1b3459', '#2b5270']],
  [-9, ['#0b1434', '#15234e', '#253a6b', '#3f5887', '#6d83a0']],
  [-4, ['#1a2a58', '#383f7a', '#6a5890', '#b7748c', '#f0a67c']],
  [0, ['#345389', '#6673a6', '#ae88a6', '#ea9f86', '#ffcf8c']],
  [5, ['#5b8dbd', '#8bb0cc', '#bfcbd0', '#ecd9b9', '#ffe8bb']],
  [16, ['#6aa5cd', '#88bbd8', '#a6cee0', '#c6dfe5', '#e4ece4']],
] as [number, string[]][]).map(([e, c]) => [e, c.map(lin)]);
function himmelfarben(e: number, frueh: boolean): F[] {
  let k = 0; while (k < HIMMEL.length - 2 && e > HIMMEL[k + 1]![0]) k++;
  const [a, x] = HIMMEL[k]!, [b, y] = HIMMEL[k + 1]!, t = kl((e - a) / (b - a)), r = x.map((c, i) => mi(c, y[i]!, t)), rosa = lin('#f3b3b8'), g = frueh ? 0.32 * sm(-8, -3, e) * (1 - sm(1, 7, e)) : 0;
  return r.map((c, i) => (i > 1 ? mi(c, rosa, g) : c));
}
const stufe = (r: readonly F[], t: number): F => { const x = kl(t) * (r.length - 1), i = Math.min(r.length - 2, Math.floor(x)); return mi(r[i]!, r[i + 1]!, x - i); };

// --- Farben -------------------------------------------------------------------
const Z = {
  holz: lin('#8a5a3a'), holz2: lin('#a8734a'), holzhell: lin('#d9a469'), holzdunkel: lin('#4b2f24'), wand: lin('#6b4634'), wand2: lin('#5a3a2c'),
  blau: lin('#2b6f80'), blau2: lin('#225a69'), creme: lin('#f1e3c4'), creme2: lin('#cdb892'), rot: lin('#a5443a'), rot2: lin('#7f322e'), dach: lin('#b5523f'), dach2: lin('#8b3b32'),
  eisen: lin('#3a4150'), eisen2: lin('#565f70'), eisenhell: lin('#8a94a3'), messing: lin('#d8a24a'), glas: lin('#9fd3d0'), schwarz: lin('#1b1d27'),
  amber: lin('#ffb648'), amberhell: lin('#ffe3a1'), amberdunkel: lin('#d97a1c'), glut: lin('#ff7a22'), zucker: lin('#ffe88a'), zuckerhell: lin('#fffbd6'), essen: lin('#fff3cf'), keton: lin('#8fe0ff'),
  haut: lin('#e8b48c'), grau: lin('#c9c6c0'), grau2: lin('#8f8d8e'), weiss: lin('#f7f3e8'), teal: lin('#5fb7a6'), rosa: lin('#ff9db0'), stein: lin('#6f7480'), stein2: lin('#565b67'), tiefe: lin('#0a1a33'), see: lin('#1d5a72'), tuerkis: lin('#3f98a8'), blauland: lin('#1c2740'),
} as const;

/** Schichten: Himmel, fernes Wasser, unter Wasser, draußen, drinnen, selbst leuchtend */
const HI = 0, FERN = 1, TIEF = 2, AUS = 3, INNEN = 4, LICHT = 5;

// --- Rumpf --------------------------------------------------------------------
const L = 100;
const linie = (p: readonly (readonly [number, number])[]) => Array.from({ length: L + 1 }, (_, u) => { let i = 1; while (i < p.length - 1 && u > p[i]![0]) i++; const [a, x] = p[i - 1]!, [b, y] = p[i]!; return x + (y - x) * sm(a, b, u) * 0.5 + (y - x) * kl((u - a) / (b - a)) * 0.5; });
const RELING = linie([[0, -9], [22, -8], [52, -8], [72, -9], [86, -12], [100, -18]]);
const DECK = RELING.map((r, u) => Math.min(r + 4, r + 4 - 0 * u));
const KIEL = linie([[0, -3], [5, 3], [12, 9], [22, 12.6], [70, 13], [82, 11], [90, 6], [96, -2], [100, -14]]);
const INNEN_A = 13, INNEN_Z = 90;

/** Kleine Bilder aus Zeichen. Punkt = durchsichtig. */
type Bildchen = readonly string[];
const KATZE_SCHLAEFT: Bildchen = ['.........w.w', '...ooowwwwww', '.owwwoowwkwk', 'owwwwwwwwwww', 'oowwwwwwwww.', '.ttttttt....'];
const KATZE_ATMET: Bildchen = ['...ooo...w.w', '..oowwwwwwww', '.owwwoowwkwk', 'owwwwwwwwwww', 'oowwwwwwwww.', '.ttttttt....'];
const KATZE_WEDELT: Bildchen = ['w..w....', 'wwww....', 'wkwk....', 'wwwo..oo', '.wwwo..o', '.wwwwooo', '.wowwww.', '.w.wwww.'];
const KATZE_SITZT: Bildchen = ['w..w....', 'wwww....', 'wkwk...o', 'wwwo...o', '.wwwo.oo', '.wwwwoo.', '.wowwww.', '.w.wwww.'];
const MENSCH: Bildchen = ['.kkkk.', 'kkkkkk', '.hhhh.', '.hehe.', '.hhhh.', 'wbwbwb', 'bwbwbw'];
const MOEWE: readonly Bildchen[] = [['w...w', '.w.w.', '..w..'], ['.....', 'wwwww', '..w..'], ['.....', '..w..', 'ww.ww']];
const DELFIN: readonly Bildchen[] = [ // springt nach links: hoch, quer, hinein
  ['..ddd.....', '.ddddd....', 'ddldddd...', 'dlldddddd.', '.l.lddddd.', '....llddd.', '......lddd', '.......d.d'],
  ['.....d.......', '...ddddd.....', '.dddddddddd..', 'ddlddddddddd.', '..llllldddddd', '.......lll..d'],
  ['.......d.d', '......dddd', '...ddddd..', '.ddddddd..', 'ddddddl...', 'dddddl....', '.ddll.....', '..d.......'],
];
type Setzen = (x: number, y: number, c: F, s: number, g?: number) => void;

export class Boot {
  /** Zwei Ebenen, damit das Bild beim Scrollen Tiefe hat: hinten Himmel, Land und fernes Wasser, vorn Boot und nahes Wasser */
  readonly hinten: Uint8ClampedArray<ArrayBuffer>; readonly vorn: Uint8ClampedArray<ArrayBuffer>;
  private a: Float32Array; private s: Uint8Array; private g: Float32Array; private li: Float32Array; private v: Uint8Array; private a1: Float32Array; private s1: Uint8Array; private g1: Float32Array;
  private felder: { d: Ding; x0: number; y0: number; x1: number; y1: number }[] = [];
  /** y0: Zeile der Wasserlinie */
  constructor(readonly w: number, readonly h: number, readonly y0: number) {
    const n = w * h; this.a = new Float32Array(n * 3); this.s = new Uint8Array(n); this.g = new Float32Array(n); this.li = new Float32Array(n * 3); this.v = new Uint8Array(n); this.a1 = new Float32Array(n * 3); this.s1 = new Uint8Array(n); this.g1 = new Float32Array(n); this.hinten = new Uint8ClampedArray(n * 4); this.vorn = new Uint8ClampedArray(n * 4);
  }

  /** Was an dieser Stelle zu sehen ist. Das Kleinste gewinnt, ein paar Punkte daneben zählen noch. */
  was(x: number, y: number): Ding | null {
    let best: Ding | null = null, q = 1e9;
    for (const f of this.felder) { const dx = Math.max(f.x0 - x, 0, x - f.x1), dy = Math.max(f.y0 - y, 0, y - f.y1), d = Math.hypot(dx, dy); if (d > 4) continue; const k = (f.x1 - f.x0 + 4) * (f.y1 - f.y0 + 4) * (1 + d * d * 0.6); if (k < q) { q = k; best = f.d; } }
    return best;
  }

  /** Am Ziel ist der Tisch gedeckt: Tee, Brot, Tomate, Ei. */
  private tisch(x: number, kai: number, t: number, p: Setzen, kerze: boolean) {
    const rot = lin('#c8463c'); for (let i = -7; i <= 7; i++) { p(x + i, kai - 6, Z.weiss, AUS); for (let y = 1; y <= 2; y++) p(x + i, kai - 6 + y, (i + y + 20) % 4 < 2 ? rot : Z.weiss, AUS); } for (const i of [-5, 5]) for (let y = 0; y < 3; y++) p(x + i, kai - 3 + y, Z.holz, AUS);
    for (let i = 0; i < 3; i++) for (let y = 0; y < 3; y++) p(x - 5 + i, kai - 9 + y, y === 0 ? Z.glas : lin('#c76a24'), AUS, 0.15); for (let i = 0; i < 5; i++) { p(x - 1 + i, kai - 7, lin('#d79a52'), AUS); if (i > 0 && i < 4) p(x - 1 + i, kai - 8, lin('#e8b873'), AUS); } p(x + 5, kai - 7, lin('#e0503f'), AUS); p(x + 6, kai - 7, lin('#e0503f'), AUS); p(x + 5, kai - 8, lin('#6fae4f'), AUS);
    if (kerze) { p(x - 2, kai - 7, Z.weiss, AUS, 0.4); p(x - 2, kai - 8, Z.weiss, AUS, 0.5); p(x - 2, kai - 9, Z.glut, LICHT, 1); p(x - 2 + (Math.sin(t * 7) > 0.9 ? 1 : 0), kai - 10, Z.amberhell, LICHT, 1.1 + 0.1 * Math.sin(t * 5)); }
    for (let k = 0; k < 3; k++) { const f = fr(t * 0.35 + k / 3); if (f < 0.85) p(x - 5 + Math.round(Math.sin(f * 7 + k) * 0.9), kai - 10 - Math.round(f * 6), [0.75, 0.76, 0.80], AUS, 0.1); }
  }

  male(z: Lage): void {
    const { w: W, h: H, y0, a: A, s: S, g: G, li: LI, v: V } = this, t = z.zeit, schwenk = Math.round((W < 150 ? W / 2 - 41 : Math.max(0, 83 - W / 2)) * sm(0.6, 1, z.land)), bx = Math.round(W / 2 - 50) - schwenk, nacht = 1 - sm(-7, 3, z.elev), hf = himmelfarben(z.elev, z.frueh), hz = y0 - 10;
    let vorne = 0; LI.fill(0); G.fill(0); V.fill(0); this.felder = [];
    const feld = (d: Ding, x0: number, a: number, x1: number, b: number) => { this.felder.push({ d, x0: Math.min(x0, x1), y0: Math.min(a, b), x1: Math.max(x0, x1), y1: Math.max(a, b) }); };
    const p = (x: number, y: number, c: F, s: number, g = 0) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = y * W + x; A[i * 3] = c[0]; A[i * 3 + 1] = c[1]; A[i * 3 + 2] = c[2]; S[i] = s; G[i] = g; V[i] = vorne; };
    const mix = (x: number, y: number, c: F, k: number) => { if (x < 0 || y < 0 || x >= W || y >= H || k <= 0) return; const j = y * W + x, i = j * 3; V[j] = V[j]! | vorne; A[i] = A[i]! + (c[0] - A[i]!) * k; A[i + 1] = A[i + 1]! + (c[1] - A[i + 1]!) * k; A[i + 2] = A[i + 2]! + (c[2] - A[i + 2]!) * k; };
    const by = (x: number, y: number) => B4[(y & 3) * 4 + (x & 3)]!;
    const sprite = (b: Bildchen, x: number, y: number, f: Record<string, F>, s: number, g = 0, spiegel = false) => b.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const c = f[r[spiegel ? r.length - 1 - i : i]!]; if (c) p(x + i, y + j, c, s, g); } });

    // 1. Himmel in Stufen, dazwischen gerastert
    const N = 15, st = Array.from({ length: N }, (_, k) => stufe(hf, k / (N - 1)));
    for (let y = 0; y < hz; y++) { const q = (y / hz) ** 1.15 * (N - 1); for (let x = 0; x < W; x++) p(x, y, st[Math.min(N - 1, Math.floor(q + by(x, y)))]!, HI); }
    const stern = (1 - sm(-11, -5, z.elev)) * (1 - z.nebel) * (1 - 0.8 * Math.max(z.regen, z.schnee, z.wolken * 0.7));
    if (stern > 0.05) for (let i = 0; i < Math.round(W * hz / 95); i++) { const x = Math.floor(ha(i, 1) * W), y = Math.floor(ha(i, 2) ** 1.3 * (hz - 4)), k = (0.25 + 0.75 * ha(i, 3) ** 2) * (0.72 + 0.28 * Math.sin(t * (0.6 + ha(i, 4) * 1.7) + i)) * stern; mix(x, y, i % 7 ? [0.85, 0.9, 1] : [1, 0.85, 0.65], k); if (ha(i, 5) > 0.95) for (const [d, e] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) mix(x + d, y + e, [0.7, 0.8, 1], k * 0.35); }
    // Mond: wächst und steigt mit dem Fasten
    let mx = -99, my = -99; const mr = 5;
    if (z.mond != null) {
      mx = Math.round(W * (0.90 - 0.10 * z.mond)); my = Math.round(hz * (0.72 - 0.50 * z.mond)); const ph = z.mond;
      for (let y = -mr - 14; y <= mr + 14; y++) for (let x = -mr - 14; x <= mr + 14; x++) {
        const r = Math.hypot(x, y), X = mx + x, Y = my + y; if (Y >= hz) continue;
        if (r <= mr + 0.35) { const nx = x / (mr + 0.35), nz = Math.sqrt(Math.max(0, 1 - (r / (mr + 0.35)) ** 2)), th = Math.acos(kl(ph * 2 - 1, -1, 1)), hell = nx * Math.sin(th) + nz * Math.cos(th) > -0.06, fleck = (x === -1 && y < 0 && y > -4) || (x > 0 && x < 3 && y === 1) || (x === -2 && y === 2); if (hell) mix(X, Y, mi([1, 0.95, 0.80], [0.74, 0.72, 0.66], fleck ? 0.55 : 0), 0.42 + 0.58 * nacht); else mix(X, Y, [0.07, 0.10, 0.20], 0.65 * nacht); }
        else { const k = Math.floor(Math.max(0, 1 - (r - mr) / 14) ** 1.8 * 5 + by(X, Y)) / 5; mix(X, Y, [0.75, 0.82, 1], k * 0.17 * (0.25 + ph) * nacht); }
      }
    }
    if (z.mond != null) feld('mond', mx - 6, my - 6, mx + 6, my + 6);
    // Wolken
    if (z.wolken > 0.03) { const ab = 0.86 - 0.52 * z.wolken, bis = 1.0 - 0.45 * z.wolken, grau = mi([0.95, 0.93, 0.92], [0.16, 0.20, 0.32], nacht), zug = t * (0.010 + 0.03 * z.wind); for (let y = 2; y < hz - 1; y++) { const c = mi(stufe(hf, 0.35 + 0.65 * (y / hz)), grau, 0.45); for (let x = 0; x < W; x++) { const a = rausch(x * 0.035 + zug, y * 0.16) * 0.65; if (a + 0.40 < ab) continue; const k = sm(ab, bis, a + rausch(x * 0.09 + t * 0.02, y * 0.32 + 9) * 0.35 + (by(x, y) - 0.5) * 0.10); if (k > 0) mix(x, y, c, k * 0.75); } } }
    // Ferne Küste: Hügel und ein Leuchtturm, dazwischen Lichter. Sie zieht mit der Fahrt vorbei.
    const weit = z.see * 40 + z.h * 9 + z.land * 30, dunst = mi(hf[4]!, hf[3]!, 0.3);
    for (let x = 0; x < W; x++) { const q = (x + weit) * 0.028, hh = Math.round(1.2 + 6.5 * rausch(q, 3) ** 1.4 + 2.2 * rausch(q * 3.1, 8)), c = mi(dunst, mal(hf[1]!, 0.55), 0.62 + 0.2 * nacht); for (let y = hz - hh; y < hz; y++) p(x, y, c, HI); if (nacht > 0.3 && ha(Math.floor(x + weit), 77) > 0.90) mix(x, hz - 1 - Math.floor(ha(x + Math.floor(weit), 78) * Math.max(1, hh - 1)), [1, 0.72, 0.38], (0.45 + 0.35 * Math.sin(t * 1.3 + x)) * nacht); }

    const laternen: [number, number, number, number][] = [];
    // Land in Sicht: erst klein am Horizont, der Leuchtturm blinkt schon
    if (z.land > 0.01 && z.land < 0.8) { const x0 = Math.round(W + 6 - 44 * sm(0, 0.55, z.land)), k = 1 - sm(0.62, 0.78, z.land), c = mi(dunst, Z.blauland, 0.5 + 0.3 * nacht); for (const [a, b, h] of [[0, 4, 9], [6, 4, 8], [13, 3, 6]] as const) for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) { mix(x0 + a + x, hz - 2 - y, c, k); if (y % 2 && x % 2 && ha(a + x, y) > 0.55) mix(x0 + a + x, hz - 2 - y, [1, 0.7, 0.35], 0.8 * k * nacht); } }
    if (z.see > 0.5 && z.h < 7.5 || z.land > 0.01 && z.land < 0.8) { const x = z.land > 0.01 ? Math.round(W - 2 - 20 * sm(0, 0.6, z.land)) : Math.round(14 - 5 * (z.h - 5)), k = z.land > 0.01 ? 1 - sm(0.62, 0.78, z.land) : 1 - sm(6.8, 7.5, z.h), b = Math.max(0, Math.cos(t * 0.9)) ** 24; for (let y = 1; y < 7; y++) mix(x, hz - 1 - y, y === 3 ? Z.rot : Z.creme, k * (0.4 + 0.5 * (1 - nacht))); mix(x, hz - 8, [1, 0.95, 0.75], k * Math.max(b, 0.25)); if (nacht > 0.2) for (let i = 1; i < 16; i++) for (const q of [-1, 1]) mix(x + i * q, hz - 8 - Math.round(i * 0.12), [1, 0.95, 0.8], k * b * nacht * 0.5 * (1 - i / 16)); }
    // Begegnungen, jede Nacht andere: ein Frachter, manchmal eine Sternschnuppe
    const wann = (n: number, a: number, b: number) => a + (b - a) * ha(Math.floor(z.los * 1e6), n), frachter = wann(1, 6.5, 11);
    if (Math.abs(z.h - frachter) < 1.2 && z.see > 0.9 && z.land <= 0) { const x = Math.round(W * 0.5 + (z.h - frachter) / 1.2 * (W * 0.62)), c = mi(dunst, Z.blauland, 0.75); for (let i = 0; i < 26; i++) { p(x + i, hz - 1, c, HI); if (i > 1 && i < 25) p(x + i, hz - 2, c, HI); if (i > 7 && i < 22 && i % 5 !== 4) { p(x + i, hz - 3, mi(c, Z.rot, 0.35), HI); if (i % 10 < 5) p(x + i, hz - 4, mi(c, Z.blau, 0.4), HI); } } for (let y = 3; y < 8; y++) for (let i = 1; i < 6; i++) p(x + i, hz - y, y > 5 && i > 4 ? c : mi(c, Z.creme, 0.25), HI); if (nacht > 0.2) { p(x + 3, hz - 6, [1, 0.8, 0.45], HI); p(x + 5, hz - 5, [1, 0.8, 0.45], HI); p(x + 24, hz - 4, [0.6, 1, 0.7], HI); p(x + 2, hz - 9, [1, 0.3, 0.25], HI); } }
    if (stern > 0.5) { const T = 23, k = Math.floor(t / T), f = (t / T - k) * T - 2; if (f > 0 && f < 0.7 && ha(k, 8) > 0.45) { const x0 = W * (0.15 + 0.6 * ha(k, 9)), a = 3 + hz * 0.35 * ha(k, 10); for (let i = 0; i < 9; i++) mix(Math.round(x0 + f * 34 - i), Math.round(a + (f * 34 - i) * 0.42), [1, 1, 1], (1 - i / 9) * Math.sin(Math.PI * f / 0.7) * stern); } }
    if (z.feuer > 0) for (const f of raketen(t, z.feuer * 0.8)) { const X = Math.round(W / 2 + f.x * W * 0.72), g = f.r * 62, Y = Math.round(hz - 6 - (f.y - 0.2) * hz * 0.85); if (f.t < 0) { for (let i = 0; i < 4; i++) mix(X, Y + Math.round(-f.t * 26) + i, [1, 0.75, 0.4], 0.8 - i * 0.2); continue; } const rr = g * (1 - Math.exp(-f.t * 3)), k = Math.exp(-f.t * 1.1), n = 14 + Math.floor(f.z * 6), farbe: F = [f.farbe[0], f.farbe[1], f.farbe[2]]; for (let i = 0; i < n; i++) { const w = (i + f.z) / n * 6.283; for (const q of [1, 0.62]) for (let s = 0; s < 3; s++) { const e = rr * q - s; if (e > 0) mix(X + Math.round(Math.cos(w) * e), Y + Math.round(Math.sin(w) * e * 0.95 + f.t * f.t * 1.6), mi(farbe, [1, 1, 1], s ? 0 : 0.5 * k), k * (1 - s * 0.3) * nacht); } } }
    // 2. Meer bis zum Boot
    const rot = kl(hf[4]![0] - hf[4]![2] * 1.1) * 1.4, meer = mi(mi(mal(mi(hf[4]!, hf[2]!, 0.35), 0.72), mi(Z.tuerkis, Z.see, nacht), 0.62 * (1 - kl(rot))), mal(Z.tiefe, 0.8), 0.50 * nacht + 0.03), meer2 = mi(mal(mi(Z.tuerkis, Z.see, 0.25 + 0.75 * nacht), 0.9 - 0.45 * nacht), Z.tiefe, 0.10 + 0.70 * nacht);
    const amp = 0.45 + 0.55 * z.wind + 2.3 * z.hunger, fahrt = 7 * z.see * (1 - sm(0.90, 1, z.land));
    const welle = (x: number) => { const X = x + t * fahrt; return amp * (0.55 * Math.sin(X * 0.095 + t * 0.9) + 0.30 * Math.sin(X * 0.21 - t * 1.25 + 1.7) + 0.15 * Math.sin(X * 0.43 + t * 2.1)); };
    for (let y = hz; y < Math.min(H, y0 + 14); y++) {
      const r = (y - hz) / 10, c0 = mi(meer, meer2, kl(r)), hell = mi(c0, hf[4]!, 0.16 + 0.12 * r), dunkel = mi(c0, Z.tiefe, 0.25), len = 2 + r * 7, lauf = t * fahrt * (0.15 + 0.6 * r), dy = ha(y, 5) * 9;
      const glanz = z.mond != null && nacht > 0.2 && (y - hz) % 2 === 0, b = Math.max(1, 1.5 + r * 5 + 2.5 * r * Math.sin(t * 1.3 + y * 2.1)), gx = mx + Math.sin(t * 0.8 + y) * r * 1.5;
      for (let x = 0; x < W; x++) { const n = ha(Math.floor((x + lauf) / len + dy), y); p(x, y, n > 0.80 ? hell : n < 0.16 ? dunkel : c0, FERN); if (glanz) { const d = Math.abs(x - gx) / b; if (d < 1) mix(x, y, [0.95, 0.93, 0.80], (0.18 + 0.50 * z.mond!) * nacht * (1 - 0.6 * d)); } }
    }
    // Hafen: dahinter die Häuser, vorn der Kai. Er gleitet beim Ablegen weg und kommt am Ziel wieder.
    const weg = z.land > 0.5 ? (1 - sm(0.6, 1, z.land)) * (W + 34) : -sm(0, 1, z.see) * (W + 34), kai = y0 - 9;
    if (Math.abs(weg) < W + 33) {
      const m = Math.round(weg * 0.6 + schwenk * 0.4), n = Math.round(weg), wand = mi(mi(dunst, [0.62, 0.60, 0.58], 0.75), Z.blauland, 0.86 * nacht), wand2 = mal(wand, 0.72), glas = mi(mal(wand, 0.45), [0.02, 0.03, 0.06], 0.6 * nacht); let nr = 0;
      const haus = (x0: number, b: number, h: number, alle: number) => { for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) { if (y < 2 && (x < 2 || x > b - 5)) continue; p(x0 + x, kai - 1 - (h - 1 - y), x > b - 4 ? wand2 : wand, HI); } for (let e = 0; e < Math.floor((h - 4) / 3); e++) for (let x = 1; x < b - 4; x += 2) { nr++; const an = nr <= alle || ha(nr, 41) > 0.86, X = x0 + x, Y = kai - 3 - e * 3; p(X, Y, an && nacht > 0.15 ? (ha(nr, 4) > 0.12 ? [1, 0.60, 0.22] : [0.65, 0.85, 1]) : glas, HI); } };
      const c = Math.round(W / 2) - schwenk, alle = Math.round(z.fenster * 118);
      for (let x = 0; x < W + 90; x++) { const X = c - 104 + x + m, h = Math.round(5 + 4 * rausch(x * 0.12, 21)); for (let y = 0; y < h; y++) p(X, kai - 1 - y, mi(dunst, Z.blauland, 0.45 + 0.42 * nacht), HI); if (nacht > 0.3 && ha(x, 63) > 0.90) p(X, kai - 2 - Math.floor(ha(x, 64) * (h - 2)), [0.9, 0.55, 0.22], HI); }
      haus(c - 77 + m, 17, 31, alle); haus(c - 57 + m, 16, 29, alle); haus(c + 24 + m, 14, 23, alle);
      feld('haus', c - 77 + m, kai - 32, c - 41 + m, kai - 2); feld('haus', c + 24 + m, kai - 24, c + 38 + m, kai - 10);
      // Hafenkran
      { const x = c + 56 + m, k = mi(dunst, Z.blauland, 0.62 + 0.3 * nacht); for (let y = 0; y < 22; y++) { p(x, kai - 1 - y, k, HI); p(x + 5, kai - 1 - y, k, HI); if (y % 5 === 0) for (let i = 0; i < 6; i++) p(x + i, kai - 1 - y, k, HI); } for (let i = -4; i < 17; i++) p(x + i, kai - 23 + Math.round(-i * 0.35), k, HI); for (let y = 0; y < 9; y++) p(x + 14, kai - 27 + y, k, HI); if (Math.sin(t * 2.2) > 0) p(x + 16, kai - 29, [1, 0.15, 0.10], HI); }
      for (let x = 0; x < W; x++) { const X = x - n, s0 = mi(Z.stein, [0.42, 0.40, 0.38], 0.5); for (let y = kai; y < Math.min(H, y0 + 14); y++) { const fuge = (y - kai) % 4 === 3 || (X + ((y - kai) >> 2) * 5 + 4000) % 10 === 0; p(x, y, y === kai ? mal(s0, 1.55) : fuge ? mal(s0, 0.62) : mal(s0, 0.92 + 0.12 * ha(X >> 1, y)), AUS); } }
      for (const u of [-64, 60]) { const x = c + u + n; for (let y = 1; y < 4; y++) for (let i = 0; i < 3; i++) p(x + i, kai - y, y === 3 || i === 0 ? Z.eisenhell : Z.eisen, AUS); }
      for (const u of [-70, 68]) { const x = c + u + n; for (let y = 1; y < 19; y++) p(x, kai - y, Z.eisen2, AUS); for (let i = -2; i < 3; i++) p(x + i, kai - 20, Z.eisen, AUS); for (let i = -1; i < 2; i++) p(x + i, kai - 19, nacht > 0.15 ? [1, 0.80, 0.48] : Z.glas, nacht > 0.15 ? LICHT : AUS, 1.05); if (nacht > 0.15) laternen.push([x, kai - 19, 26, 0.8]); }
      if (z.tisch > 0.5) { const x = c + 66 + n; this.tisch(x, kai, t, p, nacht > 0.15); if (nacht > 0.15) laternen.push([x - 2, kai - 10, 17, 1.05]); feld('tisch', x - 7, kai - 10, x + 7, kai - 1); sprite(MENSCH, x + 8, kai - 11, { k: lin('#26364f'), h: Z.haut, e: Z.schwarz, w: Z.weiss, b: lin('#33588a') }, AUS); for (let i = 0; i < 4; i++) for (let y = 0; y < 4; y++) p(x + 9 + i, kai - 4 + y, y < 3 ? lin('#33425c') : Z.schwarz, AUS); feld('du', x + 8, kai - 11, x + 13, kai - 1); }
    }

    this.a1.set(A); this.s1.set(S); this.g1.set(G); vorne = 1; // ab hier vorn
    // Unter Wasser: aufgeschnitten, nach unten dunkler
    const oben: number[] = [], tief = Math.max(24, H - y0), u0 = mal(mi(Z.tuerkis, Z.see, 0.35 + 0.65 * nacht), 0.62 - 0.28 * nacht), u1 = mal(mi(Z.see, Z.tiefe, 0.45 + 0.55 * nacht), 0.60 + 0.15 * nacht), un = Array.from({ length: 9 }, (_, k) => mi(u0, u1, k / 7)), kamm = mi(hf[4]!, [0.9, 1, 1], 0.3);
    for (let x = 0; x < W; x++) { const o = Math.round(y0 + welle(x)); oben.push(o); for (let y = Math.max(0, o); y < H; y++) p(x, y, un[Math.floor(Math.min(1, (y - o) / tief) ** 0.8 * 7 + by(x, y))]!, TIEF); mix(x, o, kamm, 0.55 - 0.2 * nacht); mix(x, o + 1, hf[4]!, 0.14); }
    if (H - y0 > 30) {
      if (nacht < 0.7) for (let y = y0 + 3; y < H; y++) for (let x = 0; x < W; x++) { const q = rausch((x + (y - y0) * 0.55 + t * 1.2) * 0.075, 4); if (q > 0.62 && (q - 0.62) * 3 > by(x, y)) mix(x, y, mi(Z.tuerkis, [0.9, 1, 0.95], 0.4), 0.075 * (1 - nacht) * (1 - (y - y0) / (H - y0))); }
      for (let k = 0; k < 3; k++) { const T = 46 + 13 * k, f = fr(t / T + ha(k, 31)), x0 = Math.round(W + 24 - f * (W + 60)), a = y0 + 19 + k * 4 + Math.round(2 * Math.sin(t * 0.3 + k)); for (let i = 0; i < 5 + 2 * k; i++) { const x = x0 + Math.round(ha(i, 40 + k) * 20), y = a + Math.round(ha(i, 50 + k) * 7), c = mi(Z.tuerkis, Z.tiefe, 0.25 + 0.5 * nacht), w = Math.sin(t * 5 + i) > 0 ? 1 : 0; mix(x, y, c, 0.7); mix(x + 1, y, c, 0.85); mix(x + 2, y, c, 0.85); mix(x + 1, y - 1, c, 0.35); if (w) mix(x + 3, y, c, 0.7); else { mix(x + 3, y - 1, c, 0.6); mix(x + 3, y + 1, c, 0.6); } } }
      for (let k = 0; k < 2; k++) { const x = Math.round(W * (0.12 + 0.72 * ha(k, 61) + 0.05 * Math.sin(t * 0.09 + k * 2))), pu = Math.sin(t * 1.1 + k * 2), y = Math.round(y0 + 21 + 4 * k + 3 * Math.sin(t * 0.13 + k)), c: F = mi([0.72, 0.82, 1], [1, 0.72, 0.85], k * 0.6), d = pu > 0 ? 3 : 2; for (let i = -d; i <= d; i++) for (let j = -2; j <= 0; j++) if (Math.hypot(i / d, j / 2.2) <= 1.05) mix(x + i, y + j, c, 0.16 + 0.30 * nacht * (j === -2 || Math.abs(i) === d ? 1 : 0.6)); for (const i of [-1, 1]) for (let j = 1; j < 6; j++) mix(x + i + Math.round(Math.sin(j * 0.9 - t * 2 + i) * 0.7), y + j, c, 0.26 * (1 - j / 7) * (0.4 + 0.6 * nacht)); }
    }
    if (z.see > 0.2 && z.land < 0.99) for (let i = 0; i < 9; i++) { const f = fr(t / 2.6 + i / 9), x = bx + 1 - Math.round(f * 20 * z.see), y = y0 + 7 - Math.round(f * 5 + 2 * ha(i, 12)); if (y > (oben[Math.max(0, x)] ?? y0)) mix(x, y, z.sommer && nacht > 0.5 ? [0.25, 1, 0.9] : [0.8, 0.95, 1], (1 - f) * (z.sommer && nacht > 0.5 ? 0.9 : 0.45)); }
    if (z.sommer && nacht > 0.5) for (let x = 0; x < W; x++) if (ha(Math.floor(x + t * fahrt), Math.floor(t * 1.6)) > 0.86) mix(x, oben[x]! + (x & 1), [0.2, 0.95, 0.9], 0.65 * nacht);
    { const w = [wann(2, 5, 8.5), wann(3, 11, 14.5)], T = 11, f = fr(t / T) * T; if (z.see > 0.9 && z.land < 0.5 && w.some((x) => Math.abs(z.h - x) < 0.6)) for (let i = 0; i < 2; i++) { const g = f - 1 - i * 0.55; if (g < 0 || g > 1.5) continue; const u = g / 1.5, x = Math.round(W - 14 - 26 * u + i * 9), y = Math.round(y0 - 1 - 11 * Math.sin(Math.PI * u)), b = u < 0.3 ? DELFIN[0]! : u > 0.68 ? DELFIN[2]! : DELFIN[1]!, c = { d: mi(lin('#5d7590'), Z.blauland, 0.55 * nacht), l: mi(lin('#c4d3dc'), Z.blauland, 0.5 * nacht) }; b.forEach((r, j) => { for (let a = 0; a < r.length; a++) { const q = c[r[a] as 'd' | 'l']; if (q && y + j < oben[Math.max(0, Math.min(W - 1, x + a))]!) p(x + a, y + j, q, HI); } }); feld('delfin', x, y, x + 13, y + 6); if (u < 0.12 || u > 0.88) for (let k = 0; k < 5; k++) mix(x + 5 + k, oben[Math.max(0, Math.min(W - 1, x + 5 + k))]! - 1 - Math.floor(ha(k, Math.floor(t * 8)) * 3), [0.9, 0.97, 1], 0.7); } }
    { const a = (z.h - 4.75) / 0.5; if (Math.abs(a) < 1 && z.see > 0.5) { const x = Math.round(W * 0.5 - a * (W * 0.62)), y = oben[Math.max(0, Math.min(W - 1, x))]!; for (let j = 0; j < 7; j++) for (let i = -Math.floor(j / 2.4); i <= Math.floor(j / 2.4); i++) p(x + i, y - 7 + j, j === 3 ? Z.creme : Z.rot, HI); const an = Math.sin(t * 2.1) > 0.55; mix(x, y - 8, an ? [1, 0.35, 0.3] : [0.3, 0.1, 0.1], 1); if (an) for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (Math.hypot(i, j) < 3.4) mix(x + i, y - 8 + j, [1, 0.3, 0.25], 0.16 * nacht); } }

    // 3. Boot
    const mitte = (welle(bx + 25) + welle(bx + 50) + welle(bx + 75)) / 3, kipp = Math.round(kl((welle(bx + 88) - welle(bx + 8)) * 0.42, -1, 1)), leicht = Math.round(kl(z.verheizt / 14) * 1.4);
    const X = (u: number) => bx + Math.round(u), Y = (u: number, v: number) => Math.round(y0 + v + mitte - leicht) + (u < 15 ? -kipp : u > 80 ? kipp : 0);
    const q = (u: number, v: number, c: F, s: number, g = 0) => p(X(u), Y(u, v), c, s, g);
    const box = (u0: number, v0: number, u1: number, v1: number, c: F, s: number, g = 0) => { for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) q(u, v, c, s, g); };
    const bild = (b: Bildchen, u: number, v: number, f: Record<string, F>, s: number, g = 0, spiegel = false) => b.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const c = f[r[spiegel ? r.length - 1 - i : i]!]; if (c) q(u + i, v + j, c, s, g); } });
    const lichter: { x: number; y: number; r: number; c: F; i: number; m: readonly number[] }[] = [];
    const lampe = (u: number, v: number, r: number, c: F, i: number, m: readonly number[]) => { if (i > 0.01) lichter.push({ x: X(u), y: Y(u, v), r, c, i, m }); };

    // Maschine: Wann kommt welcher Tropfen an, und wie hell brennt sie gerade
    const QU: { von: number; anteil: number; c: F; hell: F; weg: number }[] = [
      { von: 0, anteil: z.essen, c: Z.essen, hell: Z.weiss, weg: 26 }, { von: 100, anteil: z.zucker, c: Z.zucker, hell: Z.zuckerhell, weg: 10 }, { von: 200, anteil: z.fett, c: Z.amber, hell: Z.amberhell, weg: 22 }];
    const TAKT = 7.2, PL = 9; let puls = 0; let flamme: F = [0, 0, 0]; const tropfen: { s: number; f: number }[] = [];
    QU.forEach((s, k) => { flamme = [flamme[0] + s.c[0] * s.anteil, flamme[1] + s.c[1] * s.anteil, flamme[2] + s.c[2] * s.anteil]; for (let i = 0; i < PL; i++) { if (ha(i + s.von, 3) * 0.92 > s.anteil) continue; const f = fr(t / TAKT + i / PL + k * 0.037 + ha(i + s.von, 9) * 0.05), da = s.weg / 40; if (f < da) tropfen.push({ s: k, f: f / da }); else puls += Math.exp(-(f - da) * TAKT * 2.6) * 0.5; } });
    flamme = mi(flamme, Z.glut, 0.30 * z.fett); const ruhig = sm(0.25, 0.6, z.fett + 0.25 * z.zucker), flacker = (1 - ruhig) * 0.25 * (ha(Math.floor(t * 9), 1) - 0.5) + 0.06 * Math.sin(t * 1.43), glut = kl(0.72 + 0.38 * puls + flacker, 0.3, 1.5);

    // Hell ist, woher die Energie gerade kommt. Der Rest liegt im Halbdunkel.
    const wach = [sm(0.10, 0.45, z.essen), sm(0.12, 0.45, z.zucker) * (1 - 0.45 * sm(0.5, 0.65, z.fett)), sm(0.34, 0.56, z.fett)] as const;
    // Rumpf
    for (let u = 0; u <= L; u++) {
      const re = Math.round(RELING[u]!), de = Math.round(DECK[u]!), ki = Math.round(KIEL[u]!), innen = u >= INNEN_A && u <= INNEN_Z;
      for (let v = re; v <= ki; v++) {
        const drin = innen && v > de + 1 && v <= ki - 2;
        if (drin) { const rand = v === de + 2 || u === INNEN_A || u === INNEN_Z; q(u, v, rand ? Z.holzdunkel : (u % 5 === 0 ? Z.wand2 : Z.wand), INNEN); continue; }
        let c: F = v === re ? Z.holzhell : v === re + 1 ? Z.blau : v > 1 ? (v >= ki ? Z.rot2 : Z.rot) : v > 0 ? Z.blau2 : (v - re) % 3 === 1 ? Z.creme2 : Z.creme;
        if (innen && (v === de + 1 || v === ki - 1)) c = Z.holzhell; if (u < 2 || u > 97) c = mal(c, 0.8);
        q(u, v, c, AUS);
      }
    }
    // Das Auge am Bug, wie an alten Booten im Süden. Nachts schläft es.
    { const u = 91, v = -9; if (z.schlaf || fr(t / 5.3) > 0.975) for (let i = 0; i < 3; i++) q(u + 1 + i, v + 1, Z.blau2, AUS); else { box(u, v, u + 3, v + 2, Z.weiss, AUS, 0.3); q(u, v + 2, Z.creme, AUS); q(u + 3, v, Z.creme, AUS); const b = Math.sin(t * 0.31) > 0.5 ? 1 : 2; box(u + b, v, u + b, v + 1, Z.schwarz, AUS); } }
    // Schotten: Maschine, Tank, Laderaum, Koje
    for (const u of [34, 46, 80]) { const d = Math.round(DECK[u]!) + 2, k = Math.round(KIEL[u]!) - 2; for (let v = d; v <= k; v++) { q(u, v, Z.holz2, INNEN); } }
    const boden = 10; for (let u = 24; u <= 80; u++) { q(u, boden + 1, Z.holz, INNEN); if (u > 27) q(u, boden, mal(Z.holzdunkel, 0.7), INNEN); }

    // Laderaum: goldene Blöcke. Die vorderste Säule schmilzt, der Rest rutscht nach.
    const spalten = 6, hoch = 3, bw = 4, bh = 3; const rest = Math.max(0, z.geladen - z.verheizt);
    for (let s = 0; s < spalten; s++) {
      const u0 = 49 + s * (bw + 1), voll = kl(rest - (spalten - 1 - s) * hoch, 0, hoch); if (voll <= 0.02) continue; const px = Math.round(voll * (bh + 1));
      for (let y = 0; y < px; y++) { const v = boden - 1 - y, r = (px - 1 - y) % (bh + 1), reihe = Math.floor((px - 1 - y) / (bh + 1)); if (r === bh) continue; for (let i = 0; i < bw; i++) { if (v > KIEL[u0 + i]! - 3 || v < DECK[u0 + i]! + 2) continue; q(u0 + i, v, r === 0 ? (i === 0 ? Z.weiss : Z.amberhell) : r === bh - 1 || i === bw - 1 ? Z.amberdunkel : Z.amber, INNEN, 0.02 + 0.52 * wach[2] + (ha(s * 7 + reihe, 2) > 0.7 ? 0.05 : 0)); } }
    }
    { const auf = Math.round(9 * wach[2]); for (let v = -2; v <= boden - 1 - auf; v++) q(48, v, v % 2 ? Z.eisen2 : Z.eisenhell, INNEN); }
    // Tagestank: Zucker aus der Leber
    for (let v = -1; v <= 8; v++) for (let u = 36; u <= 44; u++) { const rand = u === 36 || u === 44, deckel = v === -1 || v === 8, st = 7 - Math.round(z.tank * 7), unter = v > st; if (deckel) q(u, v, Z.messing, INNEN); else if (rand) q(u, v, Z.glas, INNEN, 0.05); else if (unter) q(u, v, v === st + 1 ? Z.zuckerhell : ha(u, v) > 0.86 && fr(t * 0.4 + ha(u, 8)) > 0.5 ? Z.zuckerhell : Z.zucker, INNEN, 0.10 + 0.55 * wach[1]); else q(u, v, mal(Z.glas, 0.22), INNEN); if (!deckel && u === 37 && v < 7) mix(X(u), Y(u, v), Z.weiss, 0.35); if (!deckel && u === 43 && v % 3 === 1) mix(X(u), Y(u, v), Z.holzdunkel, 0.55); }

    feld('tank', X(36), Y(36, -1), X(44), Y(44, 8)); feld('ladung', X(49), Y(49, -2), X(78), Y(78, 9)); feld('kessel', X(16), Y(16, 0), X(32), Y(32, 10)); feld('atem', X(13), Y(13, -34), X(21), Y(21, -8)); feld('nachtschicht', X(82), Y(82, -2), X(89), Y(89, 6));
    // Kessel
    box(16, 0, 28, 10, Z.eisen, INNEN); box(17, -1, 27, -1, Z.eisen2, INNEN); box(16, 0, 28, 0, Z.eisenhell, INNEN); for (let v = 0; v <= 10; v++) { q(16, v, Z.eisen2, INNEN); q(28, v, mal(Z.eisen, 0.7), INNEN); } for (const [u, v] of [[17, 1], [27, 1], [17, 9], [27, 9]] as const) q(u, v, Z.eisenhell, INNEN);
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const r = Math.hypot(x, y); if (r > 4.4) continue; if (r > 3.3) { q(22 + x, 5 + y, y < 0 ? Z.messing : mal(Z.messing, 0.6), INNEN); continue; } const hoehe = 2.2 + 1.5 * puls + (1.5 - 0.8 * ruhig) * Math.sin(t * (6.5 - 3.5 * ruhig) + x * 2.1) * (1 - Math.abs(x) * 0.18) - Math.abs(x) * 0.75, f = (3 - y) / Math.max(1, hoehe + 2.4); q(22 + x, 5 + y, f > 1 ? mal(mi(Z.glut, flamme, 0.4), 0.16) : f > 0.72 ? mal(mi(Z.glut, flamme, 0.3), 0.75) : f > 0.36 ? mi(Z.glut, flamme, 0.8) : mi(flamme, Z.weiss, 0.75), LICHT, glut * (f > 1 ? 0.8 : 1)); }
    box(29, 5, 32, 7, Z.messing, INNEN); q(29, 5, Z.eisenhell, INNEN); q(32, 7, mal(Z.messing, 0.6), INNEN); box(20, -2, 23, -2, Z.eisen2, INNEN);
    // Welle und Schraube
    for (let u = 8; u <= 15; u++) q(u, 6, Z.eisenhell, u < INNEN_A ? AUS : INNEN); const dreh = Math.abs(Math.cos(t * (2 + 5 * z.see))); for (let v = -3; v <= 3; v++) if (Math.abs(v) <= 0.6 + 2.6 * dreh) q(3, 7 + v, v === 0 ? Z.eisenhell : Z.messing, AUS); q(4, 7, Z.eisenhell, AUS); q(5, 6, Z.eisenhell, AUS);

    // Tropfen auf dem Weg in den Kessel. Fett schmilzt oben an der vordersten Säule, läuft an ihr herunter und dann über den Boden.
    const fettlauf = (a: number, o: number, g: number) => {
      if (g < 0.35) { const k = g / 0.35; q(a + 1, o, Z.weiss, LICHT, 0.6 + 0.6 * k); if (k > 0.4) q(a, o, Z.amberhell, LICHT, k); return; }
      const f = ((g - 0.35) / 0.65) ** 1.7, v = o + f * (9 - o); for (let y = Math.max(o, Math.round(v) - 3); y < Math.round(v); y++) q(a, y, Z.amber, LICHT, 0.35 + 0.15 * (y - v + 3)); q(a, v, Z.amberhell, LICHT, 1); q(a, v - 1, Z.amber, LICHT, 0.9); lampe(a, v, 6, Z.amber, 0.5, [0, 0, 0.3, 0.5, 1.1, 0]);
    };
    for (const { s, f } of tropfen) {
      const Q = QU[s]!; let u: number, v: number;
      if (s === 0) { const w = f * 34; if (w < 9) { u = 56 - w; v = RELING[Math.round(u)]! - 1; } else if (w < 23) { u = 47; v = -9 + (w - 9) * 1.3; } else { u = 47 - (w - 23) * 1.4; v = 9; } }
      else if (s === 1) { u = 36 - f * 5; v = 7 + f; }
      else { const sp = Math.max(0, Math.min(spalten - 1, spalten - Math.ceil(rest / hoch))), a = 48 + sp * (bw + 1), hin = 0.24, g = f / hin; if (g < 1) { const o = boden - Math.max(2, Math.round(kl(rest - (spalten - 1 - sp) * hoch, 0, hoch) * (bh + 1))); fettlauf(a, o, g); continue; } u = a - (f - hin) / (1 - hin) * (a - 32); v = 9; }
      q(u, v, Q.hell, LICHT, 1); q(u + 1, v, Q.c, LICHT, 0.9); q(u + 1, v - 1, Q.c, LICHT, 0.7); q(u, v - 1, Q.hell, LICHT, 0.8); q(u + 2, v, Q.c, LICHT, 0.4);
      lampe(u, v, 6, Q.c, 0.5, [0, 0, 0.3, 0.5, 1.1, 0]);
    }

    // Deckshaus
    const fz = z.schlaf ? 0.12 : 0.85 + 0.15 * puls; box(25, -21, 44, -5, Z.creme, AUS); for (let v = -21; v <= -5; v++) { q(25, v, Z.creme2, AUS); q(44, v, Z.creme2, AUS); q(43, v, Z.creme2, AUS); } for (let u = 25; u <= 44; u += 1) { q(u, -5, Z.blau, AUS); q(u, -6, Z.blau2, AUS); if (u % 4 === 1) for (let v = -11; v <= -7; v++) mix(X(u), Y(u, v), Z.creme2, 0.45); }
    box(24, -23, 45, -22, Z.dach, AUS); for (let u = 23; u <= 46; u++) q(u, -22, Z.dach2, AUS); for (let u = 26; u <= 43; u++) q(u, -24, Z.dach, AUS);
    box(27, -20, 38, -12, Z.blau2, AUS); box(28, -19, 37, -13, mi(Z.holz, Z.amber, 0.35), LICHT, 0.10 + 0.55 * fz); box(40, -19, 42, -13, mi(Z.holz, Z.amber, 0.3), LICHT, 0.08 + 0.45 * fz); q(33, -19, Z.weiss, LICHT, fz); q(33, -18, Z.amberhell, LICHT, 0.9 * fz);
    const daheim = z.tisch > 0.5; if (!z.schlaf && !daheim) { const nick = Math.sin(t * 0.7) > 0.86 ? 1 : 0; feld('du', X(26), Y(26, -21), X(43), Y(43, -8)); bild(MENSCH, 29 + (Math.sin(t * 0.13) > 0.4 ? 1 : 0), -18 + nick, { k: lin('#26364f'), h: Z.haut, e: Z.schwarz, w: Z.weiss, b: lin('#33588a') }, LICHT, 0.50 + 0.2 * puls); }
    for (let v = -19; v <= -13; v++) q(35, v, Z.blau2, AUS);
    // Ketone: blaue Funken steigen aus dem Kessel zur Lampe im Steuerhaus
    if (z.keton > 0.05) for (let i = 0; i < 4; i++) { if (ha(i, 71) > z.keton * 1.1) continue; const f = fr(t / 5.5 + i / 4), v = -1 - f * 17; q(24, v, Z.keton, LICHT, 1); q(24, v + 1, Z.keton, LICHT, 0.45); lampe(24, v, 6, Z.keton, 0.5, [0, 0, 0, 1, 1, 0]); if (f > 0.93) lampe(33, -18, 14, Z.keton, 0.5, [0, 0, 0, 1, 0, 0]); }
    // Nachtschicht im Vorschiff: Man sieht sie nur ab und zu, und nie genau
    { const da = z.lampen[3] * sm(0.1, 0.7, Math.sin(t * 0.35) + 0.4 * Math.sin(t * 0.13 + 2)); if (da > 0.05) { const h = Math.sin(t * 5) > 0 ? 1 : 0, zipfel = lin('#d8544a'); for (const [u, v, c] of [[84, -1, zipfel], [84, 0, zipfel], [85, 0, zipfel], [83, 1, zipfel], [84, 1, zipfel], [85, 1, zipfel], [84, 2, Z.haut], [85, 2, Z.haut], [83, 3, Z.teal], [84, 3, Z.teal], [85, 3, Z.teal], [84, 4, Z.teal], [85, 4, Z.teal], [83, 5, Z.holzdunkel], [85, 5, Z.holzdunkel], [86, 3 - h, Z.haut], [87, 2 - h, Z.holzhell], [87, 3 - h, Z.holzhell], [88, 1 - h, Z.eisenhell], [87, 1 - h, Z.eisenhell]] as const) mix(X(u), Y(u, v), c, Math.min(1, da * 1.4)); lampe(85, 1, 12, Z.rosa, 0.9 * da, [0, 0, 0.1, 0, 1, 0]); } }
    if (nacht < 0.5 && (z.see < 0.6 || z.land > 0.15)) for (let i = 0; i < 3; i++) { const f = fr(t / (19 + 5 * i) + ha(i, 81)), x = Math.round(-8 + f * (W + 16)), y = Math.round(6 + 7 * i + 3 * Math.sin(t * 0.5 + i * 2)), b = MOEWE[[0, 1, 2, 1][Math.floor(t * (3 + i * 0.4)) % 4]!]!; if (Math.sin(t * 0.21 + i * 1.9) > -0.3) b.forEach((r, j) => { for (let a = 0; a < 5; a++) if (r[a] === 'w') mix(x + a, y + j, mi([0.98, 0.98, 0.96], Z.blauland, 0.7 * nacht), 0.95); }); }
    // Schornstein: Er atmet
    box(15, -24, 19, -5, Z.rot, AUS); for (let v = -24; v <= -5; v++) { q(15, v, Z.rot2, AUS); q(18, v, mi(Z.rot, Z.creme, 0.2), AUS); } box(15, -20, 19, -18, Z.creme, AUS); box(14, -26, 20, -25, Z.schwarz, AUS); if (nacht > 0.2) q(17, -26, Z.glut, LICHT, 0.4 + 0.4 * puls);
    // Mast, Leinen, Laternen
    for (let v = -38; v <= -5; v++) q(48, v, v % 9 === 0 ? Z.holzhell : Z.holz2, AUS); box(49, -5, 49, -5, Z.holz, AUS);
    for (let k = 1; k < 8; k++) { const f = Math.round(Math.sin(t * (2 + 4 * z.wind) - k * 0.9) * k * 0.16); for (let y = 0; y < 3 - Math.floor(k / 3); y++) q(48 - k, -38 + y + f, y === 1 && k < 6 ? Z.creme : Z.rot, AUS); }
    const seil = (u0: number, v0: number, u1: number, v1: number, h: number, c: F) => { for (let u = u0; u <= u1; u++) { const f = (u - u0) / (u1 - u0); mix(X(u), Y(u, v0 + (v1 - v0) * f + h * 4 * f * (1 - f)), c, 0.7); } };
    seil(48, -37, 98, -18, 3.5, mal(Z.creme2, 0.4 + 0.5 * (1 - nacht))); seil(20, -25, 48, -37, 1.5, mal(Z.creme2, 0.3 + 0.5 * (1 - nacht)));
    const LF: F[] = [Z.teal, Z.amber, Z.keton, Z.rosa];
    z.lampen.forEach((k, i) => { const u = 57 + i * 10, f = (u - 48) / 50, sch = Math.round(Math.sin(t * 1.1 + i * 1.7) * (0.3 + 0.9 * z.hunger + 0.4 * z.wind)), v = Math.round(-37 + 19 * f + 14 * f * (1 - f)) + 1, c = LF[i]!, an = k * (i === 3 ? 0.55 + 0.45 * Math.sin(t * 2.3 + 2 * Math.sin(t * 0.9)) : 0.94 + 0.06 * Math.sin(t * 1.9 + i)); q(u, v, Z.eisen, AUS); for (let y = 1; y <= 3; y++) for (let x = -1; x <= 1; x++) { const kern = x === 0 && y === 2; q(u + x + sch, v + y, an > 0.03 ? (kern ? mi(c, Z.weiss, 0.75) : c) : mal(Z.glas, 0.25), an > 0.03 ? LICHT : AUS, an > 0.03 ? (kern ? 1.1 : 0.75) * (0.25 + 0.75 * an) : 0); } q(u + sch, v + 4, Z.eisen, AUS); feld(`laterne${i}` as Ding, X(u) - 2, Y(u, v) - 1, X(u) + 2, Y(u, v) + 5); lampe(u, v + 2, 17, c, an * 0.75, [0.10, 0.12, 0.10, 1, 0.1, 0]); });

    if (Math.abs(weg) < 4) { const a = X(97), b = Y(97, -15), c = Math.round(W / 2) - schwenk + 61 + Math.round(weg), d = kai - 3; for (let x = a; x <= c; x++) { const f = (x - a) / Math.max(1, c - a); mix(x, Math.round(b + (d - b) * f + 5 * f * (1 - f)), Z.creme2, 0.75); } }
    // An Deck: Korb mit Essen, Luke zum Laderaum, Katze
    if (z.korb > 0.02) {
      const d = Math.round(RELING[58]!) - 1, g = 0.35 * wach[0], kiste = lin('#9a6a40'), brot = lin('#d79a52'), brot2 = lin('#f0c07a'), tom = lin('#e0503f'), kaese = lin('#f6cf5a');
      box(52, d - 1, 71, d, kiste, AUS, g * 0.5); for (let u = 52; u <= 71; u++) q(u, d - 1, mal(kiste, 1.35), AUS, g * 0.5); for (const u of [52, 58, 65, 71]) q(u, d, mal(kiste, 0.6), AUS);
      if (z.korb > 0.10) { box(61, d - 4, 69, d - 2, brot, AUS, g); for (let u = 62; u <= 68; u++) q(u, d - 5, brot2, AUS, g); for (const u of [63, 65, 67]) q(u, d - 4, brot2, AUS, g); }
      if (z.korb > 0.42) { box(57, d - 4, 59, d - 2, tom, AUS, g); q(58, d - 5, lin('#6fae4f'), AUS, g); q(57, d - 4, lin('#ff8a6e'), AUS, g); }
      if (z.korb > 0.72) { for (let k = 0; k < 4; k++) box(52 + k, d - 2 - Math.floor(k * 0.8), 52 + k, d - 2, kaese, AUS, g); q(54, d - 2, mal(kaese, 0.7), AUS, g); }
      feld('essen', X(52), Y(52, d - 5), X(71), Y(71, d)); lampe(60, d - 3, 20, [1, 0.86, 0.60], 0.9 * wach[0], [0.05, 0.06, 0, 1, 0, 0]); lampe(47, 2, 12, Z.essen, 0.7 * wach[0], [0, 0, 0, 0, 1, 0]);
    }
    const luke = wach[2] * (z.korb > 0.1 ? 0 : 1), ld = Math.round(DECK[70]!); for (let u = 64; u <= 76; u++) { const zu = Math.abs(u - 70) > 6.4 * luke; if (zu) { q(u, ld - 1, Z.holz2, AUS); } else { q(u, ld, Z.amberhell, LICHT, 0.6); q(u, ld + 1, Z.amber, LICHT, 0.5); } }
    lampe(70, ld - 1, 22, Z.amber, 0.75 * luke, [0.06, 0.06, 0, 1, 0.3, 0]);
    const fk = { w: Z.weiss, o: lin('#d98a4a'), t: Z.creme2, k: Z.schwarz }; if (daheim) { const x = Math.round(W / 2) - schwenk + 51; sprite(KATZE_SITZT, x, kai - 7, fk, AUS, 0, true); feld('katze', x, kai - 8, x + 7, kai); } else if (z.hunger > 0.45) { const v = Math.round(RELING[82]!) - 7; bild(Math.sin(t * 2.4) > 0.3 ? KATZE_SITZT : KATZE_WEDELT, 80, v, fk, AUS, 0, true); feld('katze', X(80), Y(80, v), X(87), Y(87, v + 7)); } else { const ruht = z.schlaf || Math.sin(t * 0.37) > -0.2; bild(Math.sin(t * 1.5) > 0 ? KATZE_SCHLAEFT : KATZE_ATMET, 29, -30, ruht ? { ...fk, k: Z.creme2 } : fk, AUS); feld('katze', X(29), Y(29, -31), X(41), Y(41, -25)); }
    if (z.schlaf) for (let i = 0; i < 2; i++) { const f = fr(t / 6 + i / 2), x = X(41) + Math.round(f * 5), y = Y(41, -31) - Math.round(f * 7), k = 0.8 * Math.sin(Math.PI * f), n = f > 0.5 ? 2 : 1; for (let a = 0; a <= n; a++) { mix(x + a, y, [0.85, 0.9, 1], k); mix(x + a, y + n, [0.85, 0.9, 1], k); mix(x + n - a, y + a, [0.85, 0.9, 1], k); } }

    // 4. Licht
    const wm = flamme; lampe(22, 5, 30, mi(wm, Z.glut, 0.35), 1.15 * glut, [0, 0, 0.30, 0.10, 1, 0]); lampe(40, 4, 17, Z.zucker, 0.10 + 0.75 * wach[1], [0, 0, 0.1, 0, 1, 0]); lampe(63, 5, 32, Z.amber, 0.06 + 0.95 * wach[2] * (rest > 0.3 ? 1 : 0.3), [0, 0, 0.40, 0, 1, 0]);
    lampe(33, -17, 24, Z.amber, 0.75 * fz, [0.04, 0.05, 0.04, 1, 0, 0]); lampe(86, 1, 10, Z.amber, z.schlaf ? 0.35 : 0.12, [0, 0, 0.1, 0, 1, 0]);
    for (const [x, y, r, i] of laternen) lichter.push({ x, y, r, c: [1, 0.62, 0.28], i: i * nacht, m: [0.14, 0.12, 0.10, 0.9, 0, 0] });
    for (const l of lichter) { const x0 = Math.max(0, l.x - l.r), x1 = Math.min(W - 1, l.x + l.r), a0 = Math.max(0, l.y - l.r), a1 = Math.min(H - 1, l.y + l.r); for (let y = a0; y <= a1; y++) for (let x = x0; x <= x1; x++) { const i = y * W + x, m = l.m[S[i]!]!; if (!m) continue; const d = Math.hypot(x - l.x, (y - l.y) * 1.12) / l.r; if (d >= 1) continue; const f = Math.floor((1 - d) ** 1.7 * 7 + by(x, y)) / 7, k = f * l.i * m; LI[i * 3] = LI[i * 3]! + l.c[0] * k; LI[i * 3 + 1] = LI[i * 3 + 1]! + l.c[1] * k; LI[i * 3 + 2] = LI[i * 3 + 2]! + l.c[2] * k; } }
    const dn = mi(mi(hf[4]!, [0.72, 0.75, 0.78], 0.5), [0.075, 0.105, 0.17], nacht); const tag = 1 - nacht, um: F = mi([0.19, 0.24, 0.42], mi([1.02, 0.98, 0.92], hf[4]!, 0.25), tag), in_: F = mi([0.13, 0.12, 0.17], [0.42, 0.40, 0.40], tag);

    if (z.schnee > 0.15) { const w = Z.weiss; for (let u = 25; u <= 44; u++) q(u, -25 + (u < 27 || u > 42 ? 1 : 0), w, AUS); for (let u = 0; u <= L; u++) if (ha(u, 91) < 0.35 + z.schnee * 0.6) q(u, Math.round(RELING[u]!), w, AUS); }
    // Atem: kleine Wolken aus dem Schornstein
    for (let i = 0; i < 5; i++) { const T = 4.4, f = fr(t / (T * 5) + i / 5), r = 1.2 + 4.2 * f, x = X(17) - f * (10 + 26 * z.wind + 16 * z.see) + Math.sin(f * 9 + i) * 1.5, y = Y(17, -28) - f * 15, k = (1 - f) ** 1.3 * 0.62; for (let b = -5; b <= 5; b++) for (let a = -5; a <= 5; a++) { const d = Math.hypot(a, b * 1.15) / r; if (d < 1 && (1 - d) * 1.6 + 0.15 > by(Math.round(x) + a, Math.round(y) + b)) mix(Math.round(x) + a, Math.round(y) + b, mi(mi([0.80, 0.80, 0.86], [0.30, 0.34, 0.46], nacht), Z.amber, 0.35 * z.fett * (1 - f)), k); } }

    // Route: die ganze Strecke als Farbe, das Boot als Zeiger
    if (z.route) {
      const { strecke, ort, blick } = z.route, x0 = 9, x1 = W - 10, y = H - 9; for (let x = x0; x <= x1; x++) { const f = (x - x0) / (x1 - x0), m = strecke[Math.min(strecke.length - 1, Math.floor(f * strecke.length))]!, c = mi(mi([0, 0, 0], Z.essen, 1), Z.zucker, kl(m.zucker / Math.max(0.01, m.essen + m.zucker))), g = mi(c, Z.amber, sm(0.24, 0.56, m.fett)); const da = f <= ort; if (x % 3 !== 2) { p(x, y, g, LICHT, da ? 0.95 : 0.30); if (da) p(x, y + 1, mal(g, 0.5), LICHT, 0.8); } }
      const b = (f: number, k: number, licht: number) => { const X = Math.round(x0 + f * (x1 - x0)); for (const [i, j, c] of [[-3, -2, Z.creme], [-2, -2, Z.creme], [-1, -2, Z.creme], [0, -2, Z.creme], [1, -2, Z.creme], [2, -2, Z.creme], [3, -2, Z.creme], [-2, -1, Z.rot], [-1, -1, Z.rot], [0, -1, Z.rot], [1, -1, Z.rot], [2, -1, Z.rot], [-1, -3, Z.creme], [0, -3, Z.amber], [-1, -4, Z.dach], [0, -4, Z.dach]] as const) if (k > 0.9) p(X + i, y + j + 1, c, LICHT, licht); else mix(X + i, y + j + 1, c, k); };
      for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) p(x1 - 1 + i, y - 6 + j, j % 2 && i % 2 ? Z.amber : mal(Z.stein, 1.3), LICHT, 0.8);
      if (blick != null) { b(ort, 0.35, 1); b(blick, 1, 1); } else b(ort, 1, 1);
    }

    // 5. Ausgabe. Wird etwas erklärt, tritt der Rest zurück.
    const fo = z.fokus && z.fokus.k > 0.01 ? this.felder.filter((f) => f.d === z.fokus!.d) : [], blende = (x: number, y: number) => { let d = 99; for (const f of fo) d = Math.min(d, (Math.hypot(Math.max(f.x0 - x, 0, x - f.x1), Math.max(f.y0 - y, 0, y - f.y1)) - 0.5) / (3 + 0.25 * Math.max(f.x1 - f.x0, f.y1 - f.y0))); const f = Math.min(1, Math.floor(kl(d) * 5 + by(x, y)) / 5); return 1 + z.fokus!.k * (0.45 * nacht * (1 - f) - (0.48 + 0.18 * nacht) * f); };
    const dq = dn.map(Math.sqrt) as unknown as F; // Dunst mischt sich fürs Auge gleichmäßig, sonst stehen dunkle Punkte im hellen Schleier
    const aus = (O: Uint8ClampedArray, A: Float32Array, S: Uint8Array, G: Float32Array, nur: Uint8Array | null) => { for (let i = 0, y = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      if (nur && !nur[i]) { O[i * 4 + 3] = 0; continue; }
      const s = S[i]!, g = G[i]!; let r = A[i * 3]!, gr = A[i * 3 + 1]!, b = A[i * 3 + 2]!; const l0 = LI[i * 3]!, l1 = LI[i * 3 + 1]!, l2 = LI[i * 3 + 2]!;
      if (s === AUS) { r *= um[0] + l0 + g; gr *= um[1] + l1 + g; b *= um[2] + l2 + g; } else if (s === INNEN) { r *= in_[0] + l0 + g; gr *= in_[1] + l1 + g; b *= in_[2] + l2 + g; } else if (s === LICHT) { r *= g; gr *= g; b *= g; } else { r += l0 * 0.35; gr += l1 * 0.35; b += l2 * 0.35; }
      r = Math.sqrt(r); gr = Math.sqrt(gr); b = Math.sqrt(b);
      if (z.nebel > 0.02 && s !== INNEN && s !== LICHT && s !== TIEF) { const n = rausch(x * 0.03 + t * 0.05, y * 0.11) * 0.7 + rausch(x * 0.08 - t * 0.03, y * 0.22 + 5) * 0.3, k = z.nebel * (s === AUS && nur ? 0.42 : 0.95) * (0.45 + 0.75 * n) * (1 - 0.45 * kl((hz - 6 - y) / hz)), q = Math.floor(kl(k) * 14 + by(x, y)) / 14; r += (dq[0] - r) * q; gr += (dq[1] - gr) * q; b += (dq[2] - b) * q; }
      if (fo.length) { const k = Math.sqrt(blende(x, y)); r *= k; gr *= k; b *= k; } const d = (by(x, y) - 0.5) * 0.028; O[i * 4] = 255 * Math.min(1, r + d); O[i * 4 + 1] = 255 * Math.min(1, gr + d); O[i * 4 + 2] = 255 * Math.min(1, b + d); O[i * 4 + 3] = 255;
    } };
    aus(this.hinten, this.a1, this.s1, this.g1, null); aus(this.vorn, A, S, G, V);
    if (z.schnee > 0.02 || z.regen > 0.02) { const setze = (x: number, y: number, c: number, k: number, O = this.vorn) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; if (!O[i + 3]) { O[i] = O[i + 1] = O[i + 2] = c; O[i + 3] = 255 * k; return; } O[i] = O[i]! + (c * 1.0 - O[i]!) * k; O[i + 1] = O[i + 1]! + (c - O[i + 1]!) * k; O[i + 2] = O[i + 2]! + (Math.min(255, c * 1.03) - O[i + 2]!) * k; };
      const n = Math.round(W * y0 / 95 * z.schnee * 1.6); for (let i = 0; i < n; i++) { const v = 5 + 7 * ha(i, 101), y = Math.floor(fr(ha(i, 102) + t * v / y0) * y0), x = Math.floor(fr(ha(i, 103) - t * (0.01 + 0.05 * z.wind) + 0.012 * Math.sin(t * 0.9 + i)) * W); setze(x, y, 238 - 60 * nacht, 0.55 + 0.4 * ha(i, 104)); }
      const m = Math.round(W * y0 / 70 * z.regen); for (let i = 0; i < m; i++) { const y = Math.floor(fr(ha(i, 111) + t * (1.5 + 0.5 * ha(i, 112))) * (y0 + 4)), x = Math.floor(fr(ha(i, 113) + y * 0.0022 * (1 + 2 * z.wind)) * W); setze(x, y, 200 - 70 * nacht, 0.35); setze(x, y + 1, 200 - 70 * nacht, 0.5); setze(x, y + 2, 200 - 70 * nacht, 0.35); } }
  }
}
