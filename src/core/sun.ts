// Sonnenstand, damit der Himmel in der App zur echten Tageszeit passt.
// Breite 50° Nord, Länge aus der Zeitzone geschätzt. Genau genug fürs Auge, ohne Standort.
const R = Math.PI / 180;

export function sunElevation(d: Date, lat = 50, lon = -new Date(d.getFullYear(), 0, 1).getTimezoneOffset() / 4 - 5): number {
  const doy = (d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 0)) / 86_400_000;
  const decl = -23.44 * Math.cos((2 * Math.PI * (doy + 10)) / 365.25);
  const b = (2 * Math.PI * (doy - 81)) / 364;
  const eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const solar = d.getUTCHours() * 60 + d.getUTCMinutes() + eot + 4 * lon;
  const ha = solar / 4 - 180;
  return Math.asin(Math.sin(lat * R) * Math.sin(decl * R) + Math.cos(lat * R) * Math.cos(decl * R) * Math.cos(ha * R)) / R;
}
export const isMorning = (d: Date) => sunElevation(new Date(d.getTime() + 600_000)) > sunElevation(d);

export type C = [number, number, number];
export const hex = (h: string): C => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as C;
export const mix = (a: C, b: C, t: number): C => a.map((x, i) => x + (b[i]! - x) * t) as C;
export const css = (c: C) => `rgb(${c.map(Math.round).join(' ')})`;

// Höhe der Sonne -> oben, Mitte, Horizont
const NIGHT: [number, string, string, string][] = [[-18, '#081120', '#0d1c2d', '#17304a'], [-9, '#0c1c31', '#19334f', '#33506d']];
const DAY: [number, string, string, string][] = [[7, '#79b0cc', '#b6d5de', '#eee4cf'], [16, '#74aecf', '#aed3e1', '#dcebec']];
const EVE: [number, string, string, string][] = [[-4.5, '#1b3157', '#665a86', '#df8a6c'], [0.5, '#4b719b', '#b9939f', '#f7ad70']];
const MORN: [number, string, string, string][] = [[-4.5, '#1c3858', '#5f7591', '#dba792'], [0.5, '#5583a5', '#b4bfc6', '#f7cfa6']];

export interface Sky { top: C; mid: C; low: C; dark: number; elev: number }
/** Farben des Himmels. `dark` ist 1 bei Nacht und 0 am Tag. */
export function sky(d: Date): Sky {
  const e = sunElevation(d), keys = [...NIGHT, ...(isMorning(d) ? MORN : EVE), ...DAY];
  let i = keys.findIndex((k) => e <= k[0]);
  if (i < 0) i = keys.length - 1;
  const b = keys[i]!, a = keys[Math.max(0, i - 1)]!;
  const t = a === b ? 1 : Math.max(0, Math.min(1, (e - a[0]) / (b[0] - a[0])));
  const at = (n: 1 | 2 | 3) => mix(hex(a[n]), hex(b[n]), t);
  return { top: at(1), mid: at(2), low: at(3), dark: Math.max(0, Math.min(1, (2 - e) / 10)), elev: e };
}
