// Welche Bilder vom Haus sind gerade zu sehen? Wie Keyframes im Schnitt: Jedes Bild gehört zu einem
// Sonnenstand, dazwischen wird weich übergeblendet. Jahreszeit und Wolken wählen den Tageslauf.
// Gibt es für einen Moment mehrere Bilder, bekommt jeder Tag ein anderes als der davor.
import { isMorning } from './sun';
import { addDays, dayKey } from './time';

export type Jahr = [id: string, von: string][]; // von = "MM-TT": Ab diesem Tag gilt die Jahreszeit
export type Key = [elev: number, bilder: string[]]; // aufsteigend nach Sonnenhöhe in Grad
export interface Lauf { ab: number; frueh: Key[]; spaet: Key[] } // gilt ab dieser Bewölkung, 0 bis 1
export interface Saison { id: string; laeufe: Lauf[] }
/** Höchstens zwei Bilder auf einmal, `mix` blendet von a nach b. */
export interface Wahl { a: string; b: string; mix: number }

const zahl = (von: string) => { const [m, t] = von.split('-').map(Number); return m! * 100 + t!; };
/** Die Jahreszeit wechselt über Nacht, wie der erste Schnee. */
export function jahreszeit(jahr: Jahr, d: Date): string {
  const x = (d.getMonth() + 1) * 100 + d.getDate(), o = [...jahr].sort((a, b) => zahl(a[1]) - zahl(b[1]));
  return (o.filter(([, von]) => zahl(von) <= x).pop() ?? o[o.length - 1])?.[0] ?? '';
}

const nummer = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / 864e5);
const dran = (l: string[], day: string) => l[((nummer(day) % l.length) + l.length) % l.length]!;

export function wahl(saisons: Saison[], jahr: Jahr, d: Date, elev: number, wolken: number, frueh = isMorning(d)): Wahl {
  // Kurz nach Mitternacht läuft noch der Abend des Vortags, und der Morgen erbt dessen Nacht.
  const heute = dayKey(d, 0), abend = !frueh && d.getHours() < 12 ? addDays(heute, -1) : heute, nacht = frueh ? addDays(heute, -1) : abend;
  const s = saisons.find((x) => x.id === jahreszeit(jahr, d)) ?? saisons[0]!, l = s.laeufe.filter((x) => x.ab <= wolken).pop() ?? s.laeufe[0]!, k = frueh ? l.frueh : l.spaet;
  const bild = (i: number) => dran(k[i]![1], i === 0 ? nacht : abend);
  let i = k.findIndex((x) => elev < x[0]); if (i < 0) i = k.length;
  if (i === 0) return { a: bild(0), b: bild(0), mix: 0 };
  if (i === k.length) return { a: bild(i - 1), b: bild(i - 1), mix: 0 };
  const t = (elev - k[i - 1]![0]) / (k[i]![0] - k[i - 1]![0]); return { a: bild(i - 1), b: bild(i), mix: t * t * (3 - 2 * t) };
}
