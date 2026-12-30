// Aus Uhrzeit und Wetter wird, was das Foto zeigt: welche Bilder, wie dunkel es ist, wie hell die Fenster
// leuchten, und ob die Schrift auf dem Himmel hell oder dunkel sein muss. Reine Rechnung.
import type { Jahr, Saison, Wahl } from './jahr';
import { jahreszeit, wahl } from './jahr';
import { schnuppen } from './sterne';
import { silvester } from './silvester';
import { isMorning, sunElevation } from './sun';

export interface Wetter { wolken: number; nebel: number; regen: number; schnee: number; wind: number; dunst: number }
export const KLAR: Wetter = { wolken: 0, nebel: 0, regen: 0, schnee: 0, wind: 0.15, dunst: 0.1 };
export type Farbe = [number, number, number];
/** Ein fertiges Bild: Land und Himmel als Dateien, dazu gemessene Werte. Farben linear. */
export interface Bild { datei: string; himmel: string; farben: [oben: Farbe, mitte: Farbe, unten: Farbe]; text: number[]; nacht: number; gold: number; frei: string }
export interface Album { bilder: Record<string, Bild>; saisons: Saison[]; jahr: Jahr }
export interface Stimmung extends Wetter {
  wahl: Wahl; elev: number; dunkel: number; sterne: number; fenster: number; glanz: number;
  oben: Farbe; mitte: Farbe; unten: Farbe; hell: boolean;
  /** Sternschnuppen je Minute; Möwen 0 oder 1; was in der Luft liegt (1 Blüten, 2 Staub im Gegenlicht, 3 Blätter, 4 Glühwürmchen) und wie viel */
  schnuppen: number; moewen: number; teile: number; menge: number;
  /** Feuerwerk an Silvester, 0 bis 1 */
  feuer: number;
}

const sm = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Leuchtdichte der dunklen und der hellen Schrift */
const DUNKEL = 0.017, HELL = 0.90;
const kontrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

export function stimmung(al: Album, d: Date, w: Wetter, elev = sunElevation(d), frueh = isMorning(d)): Stimmung {
  // Regen und Schnee brauchen einen vollen Himmel, sonst entscheidet die Bewölkung des Tages
  const v = wahl(al.saisons, al.jahr, d, elev, Math.max(w.wolken, w.regen > 0.15 ? 0.9 : 0, w.schnee > 0.15 ? 0.65 : 0), frueh), a = al.bilder[v.a]!, b = al.bilder[v.b]!, z = (x: number, y: number) => x + (y - x) * v.mix;
  const f = (i: 0 | 1 | 2) => a.farben[i].map((c, k) => z(c, b.farben[i][k]!)) as Farbe, dunkel = z(a.nacht, b.nacht), L = a.text.map((x, i) => z(x, b.text[i]!));
  const zeit = jahreszeit(al.jahr, d), trocken = (1 - w.regen) * (1 - w.schnee) * (1 - w.nebel), gold = z(a.gold, b.gold), klar = 1 - sm(0.25, 0.6, w.wolken);
  const [teile, menge] = zeit === 'fruehling' ? [1, (0.35 + 0.9 * w.wind) * (0.3 + 0.7 * trocken)] : zeit === 'herbst' ? [3, 0.30 + 0.9 * w.wind] : zeit === 'sommer' ? (dunkel > 0.55 ? [4, sm(0.55, 0.95, dunkel) * trocken] : [2, gold * trocken * 2]) : [2, gold * trocken * 0.8];
  const sterne = (1 - sm(-10, -4.5, elev)) * (1 - w.nebel) * (1 - w.regen) * (1 - w.schnee * 0.8) * sm(0.35, 0.95, dunkel);
  return {
    feuer: silvester(d) * sm(0.35, 0.8, dunkel) * (1 - 0.7 * w.nebel),
    schnuppen: sterne > 0.4 ? schnuppen(d) * (0.2 + 0.8 * klar) : 0, moewen: sm(-3, 0, elev) * (trocken > 0.6 ? 1 : 0), teile, menge: Math.min(1, menge),
    ...w, wahl: v, elev, dunkel, oben: f(0), mitte: f(1), unten: f(2), hell: Math.min(...L.map((x) => kontrast(x, DUNKEL))) > Math.min(...L.map((x) => kontrast(x, HELL))),
    sterne, fenster: 0.70 + 0.30 * dunkel, glanz: 0.04 + 0.96 * dunkel * (1 + w.nebel * 0.9 + w.regen * 0.35),
  };
}

/** Lineare Farbe als CSS, für Flächen, die an das Foto anschließen. */
export const anzeige = (c: readonly number[]) => `rgb(${c.map((v) => { const x = Math.min(1, v); return Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055)); }).join(' ')})`;
