// Trendgewicht: eine lokale Gerade durch alle Messungen, nahe Tage zählen mehr.
// Anders als ein gleitender Schnitt hinkt sie beim Abnehmen nicht hinterher.
// Bei wenigen Messungen wird die Steigung gegen null gezogen, damit zwei Werte
// keine wilde Prognose ergeben.
import type { Weight } from './state';
import { dayKey, daysBetween, addDays, parseDay } from './time';

export interface DayWeight { day: string; kg: number }

/** Ein Wert je logischem Tag. Mehrere Messungen: die früheste zählt (nüchtern). */
export function daily(weights: Weight[]): DayWeight[] {
  const by = new Map<string, { t: number; kg: number }>();
  for (const w of weights) {
    const d = dayKey(w.t), t = Date.parse(w.t), old = by.get(d);
    if (!old || t < old.t) by.set(d, { t, kg: w.kg });
  }
  return [...by].map(([day, v]) => ({ day, kg: v.kg })).sort((a, b) => a.day.localeCompare(b.day));
}

const TAU = 7;      // Tage
const RIDGE = 40;   // Dämpfung der Steigung

export function trendAt(day: string, pts: DayWeight[]): { kg: number; slope: number } | null {
  let s0 = 0, s1 = 0, s2 = 0, sy = 0, sxy = 0, near = Infinity;
  for (const p of pts) {
    const x = daysBetween(day, p.day);
    near = Math.min(near, Math.abs(x));
    const w = Math.exp(-Math.abs(x) / TAU);
    s0 += w; s1 += w * x; s2 += w * x * x; sy += w * p.kg; sxy += w * x * p.kg;
  }
  if (!pts.length || s0 < 1e-12) return null;
  // Weit weg von jeder Messung bleibt der letzte bekannte Stand stehen.
  if (near > 14) {
    const c = pts.reduce((a, b) => (Math.abs(daysBetween(day, b.day)) < Math.abs(daysBetween(day, a.day)) ? b : a));
    return { kg: trendAt(c.day, pts)!.kg, slope: 0 };
  }
  // Gewichtetes Zentrum abziehen: Dann dämpft RIDGE nur die Steigung, nicht das Niveau.
  const mx = s1 / s0, my = sy / s0;
  const sxx = s2 - s0 * mx * mx, sxyC = sxy - s0 * mx * my;
  const slope = sxyC / (sxx + RIDGE);
  return { kg: my - slope * mx, slope };
}

export function trendLine(pts: DayWeight[], until: string): DayWeight[] {
  if (!pts.length) return [];
  const out: DayWeight[] = [];
  const n = daysBetween(pts[0]!.day, until);
  for (let i = 0; i <= n; i++) {
    const day = addDays(pts[0]!.day, i);
    const t = trendAt(day, pts);
    if (t) out.push({ day, kg: t.kg });
  }
  return out;
}

export interface Line { slope: number; se: number; n: number; span: number }

/** Gerade durch die Messungen eines Zeitraums, mit Unsicherheit der Steigung (kg/Tag). */
export function fitLine(pts: DayWeight[], from: string, to: string): Line | null {
  const p = pts.filter((x) => x.day >= from && x.day <= to);
  const n = p.length;
  if (n < 2) return null;
  const xs = p.map((q) => daysBetween(from, q.day)), ys = p.map((q) => q.kg);
  const mx = mean(xs), my = mean(ys);
  let sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) { sxx += (xs[i]! - mx) ** 2; sxy += (xs[i]! - mx) * (ys[i]! - my); }
  if (sxx === 0) return null;
  const slope = sxy / sxx;
  let rss = 0;
  for (let i = 0; i < n; i++) rss += (ys[i]! - my - slope * (xs[i]! - mx)) ** 2;
  // Untergrenze 0,5 kg Tagesrauschen: Wenige zufällig glatte Werte sind keine Gewissheit.
  const sd = Math.max(0.5, n > 2 ? Math.sqrt(rss / (n - 2)) : 1);
  return { slope, se: (1.25 * sd) / Math.sqrt(sxx), n, span: xs[n - 1]! - xs[0]! };
}
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

export interface Outlook { perWeek: number; sure: boolean; when?: Date }

/** Tempo der letzten vier Wochen und, falls die Richtung klar ist, ein Zieldatum. */
export function outlook(pts: DayWeight[], today: string, goalKg: number): Outlook | null {
  const line = fitLine(pts, addDays(today, -27), today);
  const now = trendAt(today, pts);
  if (!line || !now || line.n < 5 || line.span < 10) return null;
  const sure = Math.abs(line.slope) > 1.5 * line.se;
  const out: Outlook = { perWeek: line.slope * 7, sure };
  const left = now.kg - goalKg;
  if (sure && line.slope < 0 && left > 0) {
    const days = left / -line.slope;
    if (days < 365 * 4) {
      const d = parseDay(today);
      out.when = new Date(d.getFullYear(), d.getMonth(), d.getDate() + Math.round(days));
    }
  }
  return out;
}

export interface House { floors: number; perWindow: number; lit: number; best: number; lost: number; left: number }
export const WINDOWS = 8;

/** Das Haus: eine Etage je Kilo zwischen Start und Ziel, acht Fenster je Etage. */
export function house(startKg: number, goalKg: number, trend: number | null, low: number | null): House {
  const total = Math.max(1, startKg - goalKg);
  const floors = Math.max(1, Math.round(total));
  const perWindow = total / (floors * WINDOWS);
  const lost = trend == null ? 0 : startKg - trend;
  const clamp = (n: number) => Math.max(0, Math.min(floors * WINDOWS, Math.floor(n / perWindow + 1e-6)));
  return {
    floors, perWindow, lost,
    lit: clamp(lost),
    best: Math.max(clamp(lost), low == null ? 0 : clamp(startKg - low)),
    left: Math.max(0, (trend ?? startKg) - goalKg),
  };
}

export interface Fenster { n: number; per: number; an: number; beste: number }
/** Fürs Foto: So viele Fenster, dass jedes 100 Gramm ist, solange das Bild genug davon hat. */
export function fenster(startKg: number, goalKg: number, trend: number | null, low: number | null, da: number): Fenster {
  const total = Math.max(0.5, startKg - goalKg), n = Math.max(1, Math.min(da, Math.round(total * 10))), per = total / n;
  const f = (kg: number | null) => (kg == null ? 0 : Math.max(0, Math.min(n, Math.floor((startKg - kg) / per + 1e-6))));
  return { n, per, an: f(trend), beste: Math.max(f(trend), f(low)) };
}
