// Echter Verbrauch aus Gewicht und Essen: Was reinkommt, minus was sich auf der
// Waage ändert. Das ist der Kern, für den MacroFactor Geld nimmt.
//
//   Verbrauch = Ø Aufnahme − Steigung(kg/Tag) × 7700
//
// Die Messung ist anfangs sehr unscharf. Deshalb wird sie mit einem Startwert
// (Uhr oder Formel) gemischt, gewichtet nach Genauigkeit. Mit jedem Tag zählt
// die eigene Messung mehr.
import type { Meal, Profile, State } from './state';
import { addDays, dayKey, daysBetween } from './time';
import { daily, fitLine, trendAt } from './trend';

export const KCAL_PER_KG = 7700;
const PRIOR_SD = 300;
const WINDOW = 28;

export interface Burn {
  kcal: number; sd: number;
  share: number;       // Anteil eigene Messung, 0..1
  prior: number;
  measured?: number;
  intake?: number;     // Ø Aufnahme an vollständigen Tagen
  days: number;        // vollständige Tage im Fenster
  weighed: number;
  need: { days: number; weighed: number; span: number }; // was noch fehlt
}

/** Mifflin-St Jeor mal 1,4: sitzender Alltag mit rund 8.000 Schritten. */
export function formulaBurn(p: Profile, kg: number, year: number): number {
  const age = Math.max(18, year - p.birthYear);
  return (10 * kg + 6.25 * p.height - 5 * age + (p.male ? 5 : -161)) * 1.4;
}

export function intakeByDay(meals: Meal[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const x of meals) if (x.kcal != null) m.set(dayKey(x.t), (m.get(dayKey(x.t)) ?? 0) + x.kcal);
  return m;
}

/** Zählt ein Tag als vollständig? Abgeschlossen, oder plausibel viel und vorbei. */
export function dayComplete(s: Pick<State, 'marks'>, day: string, kcal: number | undefined, today: string): boolean {
  if (s.marks[day]?.closed) return true;
  return day < today && kcal != null && kcal >= 1200;
}

export function estimateBurn(s: State, today: string): Burn {
  const pts = daily(s.weights);
  const tr = trendAt(today, pts);
  const prior = s.plan.burnPrior ?? formulaBurn(s.profile, tr?.kg ?? s.profile.startKg, +today.slice(0, 4));

  const from = addDays(today, -(WINDOW - 1));
  const byDay = intakeByDay(s.meals);
  const kcals: number[] = [];
  let first: string | null = null;
  for (let i = 0; i < WINDOW; i++) {
    const d = addDays(from, i);
    if (d === today && !s.marks[d]?.closed) continue;
    if (dayComplete(s, d, byDay.get(d), today)) { kcals.push(byDay.get(d) ?? 0); first ??= d; }
  }
  // Nur den Zeitraum vergleichen, für den es Essensdaten gibt.
  const start = first && first > from ? first : from;
  const line = kcals.length ? fitLine(pts, start, today) : null;
  const weighed = pts.filter((p) => p.day >= start && p.day <= today).length;
  const need = {
    days: Math.max(0, 7 - kcals.length),
    weighed: Math.max(0, 6 - weighed),
    span: Math.max(0, 10 - (line?.span ?? 0)),
  };
  const base: Burn = { kcal: prior, sd: PRIOR_SD, share: 0, prior, days: kcals.length, weighed, need };
  const covered = kcals.length / (daysBetween(start, today) + 1);
  if (!line || need.days || need.weighed || need.span || covered < 0.5) return base;

  const n = kcals.length;
  const avg = kcals.reduce((a, b) => a + b, 0) / n;
  const sdDay = Math.sqrt(kcals.reduce((a, b) => a + (b - avg) ** 2, 0) / Math.max(1, n - 1));
  // Fehlende Tage könnten anders gewesen sein, Schätzungen sind grob: beides kostet Genauigkeit.
  const seIntake = Math.sqrt((sdDay ** 2 / n) * (1.4 - Math.min(1, covered)) + (0.05 * avg) ** 2);
  const measured = avg - line.slope * KCAL_PER_KG;
  const varM = (line.se * KCAL_PER_KG) ** 2 + seIntake ** 2;
  const varP = PRIOR_SD ** 2;
  const share = varP / (varP + varM);
  return {
    ...base, measured, intake: avg, share,
    kcal: share * measured + (1 - share) * prior,
    sd: Math.sqrt((varM * varP) / (varM + varP)),
  };
}

/** Tagesziel für ein Tempo in kg/Woche. Nie mehr als ein Viertel unter dem Verbrauch, nie unter dem Boden. */
export function targetFor(burn: number, pace: number, male: boolean): { kcal: number; capped: boolean } {
  const want = burn - (pace * KCAL_PER_KG) / 7;
  const floor = Math.max(male ? 1800 : 1500, burn * 0.75);
  return { kcal: Math.round(Math.max(want, floor) / 50) * 50, capped: want < floor };
}
