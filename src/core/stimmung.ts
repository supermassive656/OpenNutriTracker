// Licht und Wetter für das Foto. Reine Rechnung: Sonnenstand + Wetter -> Farben und Stärken.
// Alle Farben sind linear, 1 = so hell wie auf der Platte (weiches Tageslicht).
import type { C } from './sun';
import { hex, isMorning, mix, sunElevation } from './sun';

export interface Wetter { wolken: number; nebel: number; regen: number; schnee: number; wind: number; dunst: number }
export interface Stimmung extends Wetter {
  oben: C; mitte: C; unten: C; land: C; lampe: C; schein: C; sonne: [number, number, number, number]; wolkeHell: C; wolkeDunkel: C;
  sterne: number; nass: number; lampen: number; fenster: number; glanz: number; korn: number; blitz: number; look: number; elev: number; dunkel: number;
}
export const KLAR: Wetter = { wolken: 0, nebel: 0, regen: 0, schnee: 0, wind: 0.15, dunst: 0.1 };

const lin = (h: string): C => hex(h).map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }) as C;
const sm = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mal = (c: C, k: number): C => [c[0] * k, c[1] * k, c[2] * k];

// Sonnenhöhe -> Himmel oben, Mitte, Horizont und das Licht auf dem Land
type K = [number, C, C, C, C];
const NACHT: K[] = [
  [-16, lin('#02050b'), lin('#07131f'), lin('#173040'), [0.020, 0.030, 0.044]],
  [-9, lin('#050f1d'), lin('#10293f'), lin('#2f5770'), [0.042, 0.064, 0.092]],
];
const ABEND: K[] = [[-5, lin('#0d2743'), lin('#345f82'), lin('#b87d66'), [0.13, 0.17, 0.23]], [-0.5, lin('#3a688f'), lin('#86a3b4'), lin('#f0a26a'), [0.42, 0.42, 0.44]]];
const MORGEN: K[] = [[-5, lin('#10304c'), lin('#4a7492'), lin('#c79a8e'), [0.14, 0.18, 0.23]], [-0.5, lin('#4577a0'), lin('#94aebd'), lin('#f1bb96'), [0.44, 0.44, 0.46]]];
const TAG: K[] = [[6, lin('#5a8fbc'), lin('#a3bccb'), lin('#eed9b8'), [0.82, 0.80, 0.76]], [14, lin('#5b91c2'), lin('#93b6d0'), lin('#c9d6da'), [0.98, 0.98, 0.97]]];

export function stimmung(d: Date, w: Wetter, elev = sunElevation(d), frueh = isMorning(d)): Stimmung {
  const keys = [...NACHT, ...(frueh ? MORGEN : ABEND), ...TAG]; let i = keys.findIndex((k) => elev <= k[0]); if (i < 0) i = keys.length - 1;
  const b = keys[i]!, a = keys[Math.max(0, i - 1)]!, t = a === b ? 1 : Math.max(0, Math.min(1, (elev - a[0]) / (b[0] - a[0]))), at = (n: 1 | 2 | 3 | 4) => mix(a[n], b[n], t);
  const hell = sm(-7, 8, elev), nacht = 1 - sm(-10, 1.5, elev), glut = sm(-8, -1, elev) * (1 - sm(3, 11, elev));
  // Geschlossene Decke: grau, tagsüber hell, nachts vom Stadtlicht leicht warm angestrahlt
  const zu = Math.max(w.wolken * w.wolken, w.nebel * 0.85, w.regen), grau = mix(mix([0.010, 0.0135, 0.018], [0.060, 0.080, 0.105], sm(-10, -3, elev)), mix([0.23, 0.265, 0.30], [0.52, 0.565, 0.60], sm(2, 16, elev)), hell) as C;
  const trueb = (1 - 0.36 * w.regen) * (1 + 0.9 * w.nebel * (1 - hell));
  let oben = at(1), mitte = at(2), unten = at(3), land = at(4);
  oben = mix(oben, mal(grau, 0.80 * trueb), zu * 0.92); mitte = mix(mitte, mal(grau, 0.94 * trueb), zu * 0.92); unten = mix(unten, mal(grau, 1.06 * trueb), zu * 0.88);
  land = mix(land, mal(mix(land, [1, 1.03, 1.06].map((v) => v * (land[0] + land[1] + land[2]) / 3) as C, 0.8), 0.80 - 0.20 * w.regen), zu);
  const warm: C = frueh ? [1, 0.62, 0.46] : [1, 0.50, 0.26];
  return {
    ...w, oben, mitte, unten, land, elev, dunkel: nacht, nass: Math.max(w.regen, 0) * 0.9,
    lampe: mal([1, 0.46, 0.135], 0.62 * sm(-1.5, -7, elev)), lampen: sm(0.5, -4, elev),
    schein: mix(mal(warm, 0.10 * glut * (1 - zu * 0.8)), mal([0.055, 0.115, 0.145], 0.34 * (1 - zu * 0.5)), sm(-6, -11, elev)),
    sonne: [warm[0], warm[1] * 1.1, warm[2], 0.75 * glut * sm(-2, 2, elev) * (1 - zu)],
    wolkeHell: mix(mix([0.030, 0.042, 0.060], mix(mal(warm, 0.75), [0.95, 0.95, 0.96], sm(2, 12, elev)), sm(-9, 0, elev)), mal(grau, 1.35), zu * 0.75),
    wolkeDunkel: mix(mix([0.006, 0.009, 0.014], mix([0.12, 0.13, 0.19], [0.42, 0.47, 0.54], sm(0, 12, elev)), sm(-10, 0, elev)), mal(grau, 0.72), zu * 0.75),
    sterne: (1 - sm(-12, -5.5, elev)) * (1 - w.nebel) * (1 - w.regen) * (1 - 0.5 * w.dunst),
    fenster: 0.70 + 0.28 * nacht, glanz: 0.05 + 0.95 * nacht * (1 + w.nebel * 0.9 + w.regen * 0.35), korn: 0.022 + 0.010 * nacht, blitz: 0, look: 1,
  };
}

/** Lineare Farbe als CSS, für Flächen, die an das Foto anschließen. */
export const anzeige = (c: C) => `rgb(${c.map((v) => { const x = Math.min(1, (v * 1.04 * (1 + v * 0.1)) / (1 + v * 0.27)); return Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055)); }).join(' ')})`;
