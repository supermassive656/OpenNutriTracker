// Statistik für die Muster-Suche. Nur Verfahren, die mit Ausreißern und schiefen Daten umgehen:
// Ränge statt Rohwerte, Mediane statt Mittelwerte.

export type Row = (number | null)[];
const num = (x: number | null | undefined): x is number => x != null && Number.isFinite(x);

export function quantile(a: number[], q: number): number {
  const b = [...a].sort((x, y) => x - y), i = (b.length - 1) * q, lo = Math.floor(i);
  return b[lo]! + (b[Math.min(b.length - 1, lo + 1)]! - b[lo]!) * (i - lo);
}
export const median = (a: number[]) => quantile(a, 0.5);

/** Ränge ab 1, gleiche Werte teilen sich den mittleren Rang. */
export function ranks(a: number[]): number[] {
  const o = a.map((_, i) => i).sort((x, y) => a[x]! - a[y]!), r = new Array<number>(a.length);
  for (let i = 0; i < o.length;) { let j = i; while (j + 1 < o.length && a[o[j + 1]!] === a[o[i]!]) j++; for (let k = i; k <= j; k++) r[o[k]!] = (i + j) / 2 + 1; i = j + 1; }
  return r;
}
export function pearson(x: number[], y: number[]): number {
  const n = x.length, mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n;
  let xy = 0, xx = 0, yy = 0; for (let i = 0; i < n; i++) { const a = x[i]! - mx, b = y[i]! - my; xy += a * b; xx += a * a; yy += b * b; }
  return xx && yy ? xy / Math.sqrt(xx * yy) : 0;
}
export const spearman = (x: number[], y: number[]) => pearson(ranks(x), ranks(y));

/** Zweiseitiges p zur t-Verteilung, über die unvollständige Betafunktion. */
export function pT(t: number, df: number): number {
  if (df <= 0) return 1;
  const x = df / (df + t * t), a = df / 2, b = 0.5;
  if (x <= 0) return 0; if (x >= 1) return 1;
  const front = Math.exp(lg(a + b) - lg(a) - lg(b) + a * Math.log(x) + b * Math.log(1 - x));
  return Math.min(1, x < (a + 1) / (a + b + 2) ? (front * cf(x, a, b)) / a : 1 - (front * cf(1 - x, b, a)) / b);
}
function lg(z: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = z, s = 1.000000000190015; const t = z + 5.5 - (z + 0.5) * Math.log(z + 5.5);
  for (const k of c) s += k / ++y; return -t + Math.log((2.5066282746310005 * s) / z);
}
function cf(x: number, a: number, b: number): number {
  let c = 1, d = 1 - ((a + b) * x) / (a + 1); d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); let h = d;
  for (let m = 1; m <= 200; m++) {
    const m2 = 2 * m; let k = (m * (b - m) * x) / ((a - 1 + m2) * (a + m2));
    d = 1 + k * d; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); c = 1 + k / c; if (Math.abs(c) < 1e-30) c = 1e-30; h *= d * c;
    k = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + 1 + m2));
    d = 1 + k * d; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); c = 1 + k / c; if (Math.abs(c) < 1e-30) c = 1e-30; const e = d * c; h *= e;
    if (Math.abs(e - 1) < 1e-10) break;
  }
  return h;
}
/** Zweiseitiges p zur Normalverteilung. */
export function pZ(z: number): number {
  const x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + 0.5 * x);
  return Math.min(1, t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))));
}

/** Median, ohne alles zu sortieren: Nach drei Jahren sind es eine halbe Million Steigungen. Ordnet `a` dabei um. */
export function mitte(a: Float64Array): number {
  const n = a.length, k = (n - 1) >> 1; let lo = 0, hi = n - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1, x = a[lo]!, y = a[m]!, z = a[hi]!, p = x < y ? (y < z ? y : x < z ? z : x) : x < z ? x : y < z ? z : y;
    let i = lo, j = hi; while (i <= j) { while (a[i]! < p) i++; while (a[j]! > p) j--; if (i <= j) { const t = a[i]!; a[i] = a[j]!; a[j] = t; i++; j--; } }
    if (k <= j) hi = j; else if (k >= i) lo = i; else break;
  }
  if (n % 2) return a[k]!;
  let r = Infinity; for (let i = k + 1; i < n; i++) if (a[i]! < r) r = a[i]!; return (a[k]! + r) / 2;
}
/** Mittlere Steigung aller Punktepaare. Ein paar verrückte Tage verbiegen sie nicht. */
export function theilSen(x: number[], y: number[]): number {
  const n = x.length, m = new Float64Array((n * (n - 1)) / 2); let c = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (x[j] !== x[i]) m[c++] = (y[j]! - y[i]!) / (x[j]! - x[i]!);
  return c ? mitte(m.subarray(0, c)) : 0;
}

/** Zieht den langsamen Verlauf ab: Abstand zum gleitenden Median über gut vier Wochen. So ähneln sich zwei Reihen nicht nur, weil beide in dieselbe Richtung treiben.
 *  Das Fenster liegt immer mittig und wird zum Rand hin schmaler. Ein einseitiges Fenster würde dort selbst einen Zusammenhang erzeugen. Die ersten und letzten drei Tage fallen weg. */
export function detrend(a: Row, w = 29, need = 7): Row {
  const h = Math.floor(w / 2);
  return a.map((v, i) => { if (!num(v)) return null; const k = Math.min(h, i, a.length - 1 - i), n = a.slice(i - k, i + k + 1).filter(num); return n.length >= need ? v - median(n) : null; });
}
/** Zieht den Unterschied zwischen zwei Gruppen von Tagen ab, etwa Werktag und Wochenende. */
export function degroup(a: Row, g: boolean[], need = 8): Row {
  const m = [false, true].map((k) => { const v = a.filter((x, i): x is number => num(x) && g[i] === k); return v.length >= need ? median(v) : null; });
  return m[0] == null || m[1] == null ? a : a.map((v, i) => (num(v) ? v - m[g[i] ? 1 : 0]! : null));
}
/** Ähnlichkeit mit dem Vortag. */
export function ac1(a: Row): number {
  const x: number[] = [], y: number[] = []; for (let i = 1; i < a.length; i++) { const p = a[i - 1], q = a[i]; if (num(p) && num(q)) { x.push(p); y.push(q); } }
  return x.length > 8 ? pearson(x, y) : 0;
}

export interface Pair { n: number; neff: number; r: number; p: number; r1: number; r2: number }
/** Rangkorrelation zweier Reihen. Tage, die ihrem Vortag ähneln, zählen weniger als ganze Beobachtungen. `null`: zu wenig Paare. */
export function relate(x: Row, y: Row): Pair | null {
  const at: number[] = []; x.forEach((v, i) => { if (num(v) && num(y[i])) at.push(i); });
  const n = at.length; if (n < 8) return null;
  const X = at.map((i) => x[i]!), Y = at.map((i) => y[i]!), r = spearman(X, Y), a = ac1(x) * ac1(y), neff = Math.max(4, Math.min(n, (n * (1 - a)) / (1 + a)));
  const t = r * Math.sqrt((neff - 2) / Math.max(1e-9, 1 - r * r)), h = n >> 1;
  return { n, neff, r, p: pT(t, neff - 2), r1: spearman(X.slice(0, h), Y.slice(0, h)), r2: spearman(X.slice(h), Y.slice(h)) };
}

/** Wilcoxon-Vorzeichen-Rang-Test, exakt ausgezählt: Liegen die Abstände auf einer Seite? */
export function signedRank(d: number[]): number {
  const v = d.filter((x) => x !== 0), n = v.length; if (n < 5) return 1;
  const r = ranks(v.map(Math.abs)).map((x) => Math.round(x * 2)), plus = r.reduce((a, x, i) => a + (v[i]! > 0 ? x : 0), 0), all = r.reduce((a, x) => a + x, 0);
  if (n > 60) { const m = all / 2, s = Math.sqrt(r.reduce((a, x) => a + x * x, 0)) / 2; return pZ((plus - m) / s); }
  let ways = new Float64Array(all + 1); ways[0] = 1;
  for (const x of r) { const w = new Float64Array(all + 1); for (let i = 0; i <= all; i++) { if (ways[i]) { w[i]! += ways[i]! / 2; w[i + x]! += ways[i]! / 2; } } ways = w; }
  const lo = Math.min(plus, all - plus); let p = 0; for (let i = 0; i <= lo; i++) p += ways[i]!;
  return Math.min(1, 2 * p);
}

/** Gibt es einen Zeitpunkt, ab dem die Werte anders liegen? Verglichen wird mit tausenden zufälligen Reihenfolgen derselben Werte. Schlägt bei Stufen und bei Rampen an. Gedacht für Wochenmediane, einzelne verrückte Tage sind darin schon verschwunden. */
export function change(y: number[], edge = 2, rounds = 3999): { at: number; p: number; r: number } {
  const n = y.length, r = ranks(y), all = y.reduce((a, b) => a + b, 0);
  const best = (q: number[]) => { let s = 0, m = 0, k = edge; for (let i = 0; i < edge; i++) s += q[i]!; for (let i = edge; i <= n - edge; i++) { const d = Math.abs(s / i - (all - s) / (n - i)) * Math.sqrt((i * (n - i)) / n); if (d > m + 1e-9) { m = d; k = i; } s += q[i]!; } return { m, k }; };
  if (n < edge * 2 + 1) return { at: 0, p: 1, r: 0 };
  const o = best(y), q = [...y]; let seed = 20261230, hit = 0;
  for (let t = 0; t < rounds; t++) { for (let i = n - 1; i > 0; i--) { seed = (seed * 48271) % 2147483647; const j = seed % (i + 1), x = q[i]!; q[i] = q[j]!; q[j] = x; } if (best(q).m >= o.m - 1e-9) hit++; }
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
  return { at: o.k, p: (hit + 1) / (rounds + 1), r: (mean(r.slice(o.k)) - mean(r.slice(0, o.k))) / (n / 2) };
}

/** Benjamini-Hochberg: Wer viele Fragen stellt, bekommt zufällig ein paar Ja. q sagt, welcher Anteil der Treffer Zufall sein dürfte. */
export function bh(p: number[]): number[] {
  const m = p.length, o = p.map((_, i) => i).sort((a, b) => p[b]! - p[a]!), q = new Array<number>(m); let min = 1;
  o.forEach((i, k) => { min = Math.min(min, (p[i]! * m) / (m - k)); q[i] = min; });
  return q;
}
