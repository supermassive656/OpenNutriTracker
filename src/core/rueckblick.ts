// Wie ging es in den Jahren davor um diese Zeit weiter? Nur aus den eigenen Nächten, kein Durchschnitt anderer Leute.
// Verglichen wird die Einschlafzeit: je Woche ein Punkt, der Median von zwei Wochen rund um den Tag.
import type { State } from './state';
import { zielBett } from './kurs';
import { nights } from './sleep';
import { dayKey, daysBetween, fmtHm } from './time';

/** So viele Tage vor und nach heute sind zu sehen. */
export const VOR = 70, NACH = 112;
/** 52 Wochen, damit Wochentage auf Wochentagen liegen. */
export const JAHR = 364;

export interface Zug { jahre: number; punkte: (number | null)[]; damals: number; zurueck: { tage: number; um: number } | null }
/** Zeiten in Minuten seit 18 Uhr, `tage` relativ zu heute. */
export interface Rueckblick { tage: number[]; jetzt: (number | null)[]; zuege: Zug[]; ziel: number }

const median = (a: number[]) => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m]! : (b[m - 1]! + b[m]!) / 2; };

export function rueckblick(s: State, today: string): Rueckblick | null {
  const erste = s.sleep[0]; if (!erste) return null;
  const n = Math.min(4 * JAHR, daysBetween(dayKey(erste.wake), today) + 1); if (n < JAHR - NACH) return null;
  const alle = nights(s.sleep, today, n), um = (t: number) => { const v: number[] = []; for (let i = t - 7; i < t + 7; i++) { const q = i > 0 ? null : alle[n - 1 + i]; if (q) v.push(q.bed); } return v.length >= 5 ? median(v) : null; };
  const tage: number[] = []; for (let d = -VOR; d <= NACH; d += 7) tage.push(d);
  const ziel = zielBett(s.plan) + 60, zuege: Zug[] = [];
  for (let j = 1; j * JAHR - NACH < n; j++) {
    const ab = -j * JAHR, punkte = tage.map((d) => um(ab + d)), damals = um(ab); if (damals == null || tage.filter((d, i) => d > 0 && punkte[i] != null).length < 8) continue;
    // Wieder da ist, wer eine Woche lang nicht nur einmal kurz unter der Grenze liegt.
    let zurueck: Zug['zurueck'] = null; if (damals > ziel + 60) for (let d = 7; d <= 150 && !zurueck; d++) { const a = um(ab + d), b = um(ab + d + 14); if (a != null && b != null && a <= ziel + 30 && b <= ziel + 60) zurueck = { tage: d, um: a }; }
    zuege.push({ jahre: j, punkte, damals, zurueck });
  }
  return zuege.length ? { tage, jetzt: tage.map((d) => (d <= 0 ? um(d) : null)), zuege, ziel } : null;
}

const ZAHL = ['', 'einer', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
export const vorJahren = (j: number) => (j === 1 ? 'vor einem Jahr' : `vor ${ZAHL[j] ?? j} Jahren`);
const wochen = (d: number) => { const w = Math.max(1, Math.round(d / 7)); return `${ZAHL[w] ?? w} ${w === 1 ? 'Woche' : 'Wochen'} später`; };
export const zeit5 = (m: number) => fmtHm(Math.round(m / 5) * 5 + 1080);
/** "Das hattest du schon: vor einem Jahr 03:00, sieben Wochen später 00:55." Nur wenn es jetzt spät ist, damals auch so spät war und wieder besser wurde. */
export function rueckSatz(r: Rueckblick): string | null {
  const jetzt = r.jetzt[r.tage.indexOf(0)]; if (jetzt == null || jetzt <= r.ziel) return null;
  const z = r.zuege.filter((x) => x.zurueck), t = z.map((x) => `${vorJahren(x.jahre)} ${zeit5(x.damals)}, ${wochen(x.zurueck!.tage)} ${zeit5(x.zurueck!.um)}.`);
  return t.length ? `Das hattest du schon: ${t.map((x, i) => (i ? x[0]!.toUpperCase() + x.slice(1) : x)).join(' ')}` : null;
}
