// Muster in den eigenen Daten: eine feste Liste von Fragen, jeden Tag neu gerechnet.
// Regeln, damit aus Zufall kein Muster wird:
//  - Die Fragen stehen vorher fest, und alle zählen mit (Benjamini-Hochberg).
//  - Langsame Verläufe und der Unterschied Werktag/Wochenende werden vorher abgezogen.
//  - Unter 20 gemeinsamen Tagen gibt es keine Antwort.
//  - "Klar" heißt: auch in beiden Hälften des Zeitraums dieselbe Richtung.
//  - Es bleibt ein Zusammenhang. Eine Ursache kann die App nicht beweisen.
import type { State } from './state';
import { addDays, clock, dayKey, daysBetween, fmtDur, fmtHm, int, kg, minOfDay, parseDay, weekday } from './time';
import { nights } from './sleep';
import { daily } from './trend';
import { dayComplete, intakeByDay } from './burn';
import { fastHours } from './fast';
import type { Row } from './stats';
import { bh, change, degroup, detrend, median, quantile, relate, signedRank, theilSen } from './stats';

export type Mid = 'bed' | 'wake' | 'sleep' | 'steps' | 'last' | 'fast' | 'sweet' | 'kcal' | 'train' | 'out' | 'dkg';
export interface Measure {
  name: string; night: boolean;
  fmt: (v: number) => string;
  diff: (d: number) => string;                 // "35 Min weniger Schlaf"
  je: readonly [string, string];               // mehr, weniger
  desto: readonly [string, string];            // {z} ist die Zeitangabe
  am: (d: number) => string;                   // "Am Wochenende …"
  per: readonly [number, string];
  ends: readonly [string, string];             // unteres und oberes Drittel
}
const later = (d: number) => `${fmtDur(Math.abs(d))} ${d > 0 ? 'später' : 'früher'}`, more = (d: number, a = 'mehr', b = 'weniger') => (d > 0 ? a : b);
const at18 = (v: number) => fmtHm(v + 1080), at5 = (v: number) => fmtHm(v + 300), num = (x: number | null | undefined): x is number => x != null;

export const MEASURES: Record<Mid, Measure> = {
  bed: { name: 'Einschlafzeit', night: true, fmt: at18, diff: (d) => `${later(d)} eingeschlafen`, je: ['später du einschläfst', 'früher du einschläfst'], desto: ['später schläfst du{z} ein', 'früher schläfst du{z} ein'], am: (d) => `schläfst du ${later(d)} ein`, per: [60, 'Pro Stunde später eingeschlafen'], ends: ['früh', 'spät'] },
  wake: { name: 'Aufwachzeit', night: true, fmt: at18, diff: (d) => `${later(d)} aufgewacht`, je: ['später du aufwachst', 'früher du aufwachst'], desto: ['später wachst du{z} auf', 'früher wachst du{z} auf'], am: (d) => `wachst du ${later(d)} auf`, per: [60, 'Pro Stunde später aufgewacht'], ends: ['früh', 'spät'] },
  sleep: { name: 'Schlafdauer', night: true, fmt: fmtDur, diff: (d) => `${fmtDur(Math.abs(d))} ${more(d)} Schlaf`, je: ['länger du schläfst', 'kürzer du schläfst'], desto: ['länger schläfst du{z}', 'kürzer schläfst du{z}'], am: (d) => `schläfst du ${fmtDur(Math.abs(d))} ${more(d, 'länger', 'kürzer')}`, per: [60, 'Pro Stunde Schlaf mehr'], ends: ['kurz', 'lang'] },
  steps: { name: 'Schritte', night: false, fmt: int, diff: (d) => `${int(Math.round(Math.abs(d) / 10) * 10)} Schritte ${more(d)}`, je: ['mehr Schritte du gehst', 'weniger Schritte du gehst'], desto: ['mehr Schritte gehst du{z}', 'weniger Schritte gehst du{z}'], am: (d) => `gehst du ${int(Math.round(Math.abs(d) / 10) * 10)} Schritte ${more(d)}`, per: [1000, 'Pro 1.000 Schritte mehr'], ends: ['wenig', 'viel'] },
  last: { name: 'Letztes Essen', night: false, fmt: at5, diff: (d) => `${later(d)} gegessen`, je: ['später du zuletzt isst', 'früher du zuletzt isst'], desto: ['später isst du{z} zuletzt', 'früher isst du{z} zuletzt'], am: (d) => `isst du ${later(d)} zum letzten Mal`, per: [60, 'Pro Stunde später gegessen'], ends: ['früh', 'spät'] },
  fast: { name: 'Fastenstunden', night: false, fmt: (v) => fmtDur(v * 60), diff: (d) => `${fmtDur(Math.abs(d) * 60)} ${more(d, 'länger', 'kürzer')} gefastet`, je: ['länger du fastest', 'kürzer du fastest'], desto: ['länger fastest du{z}', 'kürzer fastest du{z}'], am: (d) => `fastest du ${fmtDur(Math.abs(d) * 60)} ${more(d, 'länger', 'kürzer')}`, per: [1, 'Pro Stunde länger'], ends: ['kurz', 'lang'] },
  sweet: { name: 'Süßes', night: false, fmt: (v) => `${v}-mal`, diff: (d) => `${kg(Math.abs(d))}-mal ${more(d)} Süßes`, je: ['mehr Süßes du isst', 'weniger Süßes du isst'], desto: ['mehr Süßes isst du{z}', 'weniger Süßes isst du{z}'], am: (d) => `isst du ${more(d)} Süßes`, per: [1, 'Pro Süßigkeit mehr'], ends: ['wenig', 'viel'] },
  kcal: { name: 'Kalorien', night: false, fmt: (v) => `${int(v)} kcal`, diff: (d) => `${int(Math.abs(d))} kcal ${more(d)}`, je: ['mehr Kalorien du isst', 'weniger Kalorien du isst'], desto: ['mehr Kalorien isst du{z}', 'weniger Kalorien isst du{z}'], am: (d) => `isst du ${int(Math.abs(d))} kcal ${more(d)}`, per: [100, 'Pro 100 kcal mehr'], ends: ['wenig', 'viel'] },
  train: { name: 'Training', night: false, fmt: (v) => `${Math.round(v)} Min`, diff: (d) => `${Math.round(Math.abs(d))} Min Training ${more(d)}`, je: ['mehr du trainierst', 'weniger du trainierst'], desto: ['mehr trainierst du{z}', 'weniger trainierst du{z}'], am: (d) => `trainierst du ${Math.round(Math.abs(d))} Min ${more(d)}`, per: [10, 'Pro 10 Minuten mehr'], ends: ['wenig', 'viel'] },
  out: { name: 'Draußen um', night: false, fmt: at5, diff: (d) => `${later(d)} draußen`, je: ['später du rausgehst', 'früher du rausgehst'], desto: ['später gehst du{z} raus', 'früher gehst du{z} raus'], am: (d) => `gehst du ${later(d)} raus`, per: [60, 'Pro Stunde später draußen'], ends: ['früh', 'spät'] },
  dkg: { name: 'Gewicht am nächsten Morgen', night: false, fmt: (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${kg(Math.abs(v))} kg`, diff: (d) => `${Math.round(Math.abs(d) * 100) * 10} g ${more(d)} auf der Waage`, je: ['mehr du zunimmst', 'mehr du abnimmst'], desto: ['schwerer bist du am nächsten Morgen', 'leichter bist du am nächsten Morgen'], am: (d) => `nimmst du ${more(d, 'zu', 'ab')}`, per: [1, 'Pro Kilo mehr'], ends: ['leichter', 'schwerer'] },
};

export interface Table { days: string[]; v: Record<Mid, Row>; frei: boolean[] }
/** Eine Zeile je Tag. Die Nacht steht bei dem Tag, an dem man aufwacht, davor. */
export function table(s: State, today: string, max = 1200): Table {
  const first = [s.sleep[0] && dayKey(s.sleep[0].wake), Object.keys(s.steps).sort()[0], s.meals[0] && dayKey(s.meals[0].t), s.fasts[0] && dayKey(s.fasts[0].start), s.weights[1] && dayKey(s.weights[0]!.t)].filter((d): d is string => !!d && d <= today).sort()[0] ?? today;
  const n = Math.max(1, Math.min(max, daysBetween(first, today) + 1)), days = Array.from({ length: n }, (_, i) => addDays(today, i - n + 1)), at = new Map(days.map((d, i) => [d, i]));
  const empty = (): Row => new Array<number | null>(n).fill(null), v = Object.fromEntries((Object.keys(MEASURES) as Mid[]).map((k) => [k, empty()])) as Record<Mid, Row>;
  const put = (m: Mid, day: string, x: number, join?: (a: number, b: number) => number) => { const i = at.get(day); if (i != null) { const o = v[m][i]; v[m][i] = o != null && join ? join(o, x) : x; } };
  nights(s.sleep, today, n).forEach((q, i) => { if (q) { v.bed[i] = q.bed; v.wake[i] = q.wake; v.sleep[i] = q.min; } });
  // Heute läuft noch, und unter 1.000 Schritten lag die Uhr auf dem Tisch.
  for (const [d, x] of Object.entries(s.steps)) if (d < today && x >= 1000) put('steps', d, x);
  for (const f of s.fasts) { put('last', dayKey(f.start), minOfDay(f.start), Math.max); if (f.end) { const h = fastHours(f); if (h >= 6) put('fast', dayKey(f.end), h, Math.max); } }
  for (const m of s.meals) { const d = dayKey(m.t); if (d < today) { put('last', d, minOfDay(m.t), Math.max); put('sweet', d, m.kind === 'suess' ? 1 : 0, (a, b) => a + b); } }
  for (const [d, k] of intakeByDay(s.meals)) if (d < today && dayComplete(s, d, k, today)) put('kcal', d, k);
  if (s.training.length) { const from = dayKey(s.training[0]!.t); days.forEach((d, i) => { if (d >= from && d < today) v.train[i] = 0; }); for (const t of s.training) { const d = dayKey(t.t); if (d < today) put('train', d, t.sec / 60, (a, b) => a + b); } }
  for (const [d, m] of Object.entries(s.marks)) if (m.out) put('out', d, minOfDay(m.out));
  const w = new Map(daily(s.weights).map((q) => [q.day, q.kg])); days.forEach((d, i) => { const a = w.get(d), b = w.get(addDays(d, 1)); if (a != null && b != null) v.dkg[i] = b - a; });
  return { days, v, frei: days.map((d) => weekday(d) % 6 === 0) };
}

/** Ein kürzerer Zeitraum ist einfach das Ende der Tabelle. */
export const ende = (t: Table, n: number): Table => (n >= t.days.length ? t : { days: t.days.slice(-n), frei: t.frei.slice(-n), v: Object.fromEntries((Object.keys(MEASURES) as Mid[]).map((k) => [k, t.v[k].slice(-n)])) as Table['v'] });

export const shift = (a: Row, lag: number): Row => (lag ? [...a.slice(lag), ...new Array<number | null>(lag).fill(null)] : a);
/** Wie viele Tage später die zweite Größe zählt: Nach dem Tag kommt die Nacht des nächsten Datums. */
export const natural = (a: Mid, b: Mid): 0 | 1 => (!MEASURES[a].night && MEASURES[b].night ? 1 : 0);
const zeit = (a: Mid, b: Mid, lag: number) => (MEASURES[a].night ? (MEASURES[b].night ? (lag ? ' in der Nacht darauf' : '') : ' am Tag danach') : MEASURES[b].night ? ' in der Nacht danach' : lag ? ' am Tag darauf' : '');
/** "Je später du einschläfst, desto kürzer schläfst du." */
export const satz = (a: Mid, b: Mid, lag: number, r: number) => `Je ${MEASURES[a].je[0]}, desto ${MEASURES[b].desto[r > 0 ? 0 : 1].replace('{z}', zeit(a, b, lag))}.`;
export const frage = (a: Mid, b: Mid, lag: number) => (a === b ? `${MEASURES[a].name} von ${MEASURES[a].night ? 'Nacht zu Nacht' : 'Tag zu Tag'}` : `${MEASURES[a].name} und ${MEASURES[b].name}${b === 'dkg' ? '' : zeit(a, b, lag)}`);

export type Status = 'klar' | 'hinweis' | 'nichts' | 'wenig';
export interface Muster {
  id: string; kind: 'paar' | 'woche' | 'verlauf'; a?: Mid; b: Mid; lag: 0 | 1;
  frage: string; title: string; detail: string; note?: string;
  status: Status; n: number; need: number; unit: string; p: number; q: number; r: number; split?: number;
  je?: number;               // um wie viel sich b ändert, je Einheit von a (MEASURES[a].per)
  klein?: boolean;           // sicher gemessen, aber zu klein, um etwas zu bedeuten
}
/** Anteil falscher Treffer, der hingenommen wird. Geprüft an erfundenen Menschen ohne Muster, siehe tests/muster.test.ts. */
const KLAR = 0.03, HINWEIS = 0.15, NEED = 20, WEEKS = 8;
/** Ab einem Jahr Daten ist auch ein schwacher Zusammenhang sicher erkennbar. Was noch darunter liegt, ist dann kein Zufall mehr, aber auch ohne Bedeutung. */
const LANG = 365, stark = (n: number) => (n >= LANG ? 0.12 : 0.2);
/** Dasselbe für das Wochenende: Kleinere Unterschiede sind nach einem Jahr zwar messbar, aber egal. */
const KAUM: Partial<Record<Mid, number>> = { bed: 15, wake: 15, sleep: 15, last: 15, steps: 500, kcal: 100 };
const PAIRS: readonly (readonly [Mid, Mid, (0 | 1)?])[] = [
  ['bed', 'sleep'], ['sleep', 'steps'], ['steps', 'sleep'], ['steps', 'bed'], ['wake', 'bed', 1], ['sleep', 'sleep', 1],
  ['last', 'bed'], ['last', 'sleep'], ['out', 'bed'], ['train', 'sleep'], ['sleep', 'sweet'], ['sleep', 'kcal'],
  ['fast', 'dkg'], ['steps', 'dkg'], ['sweet', 'dkg'], ['kcal', 'dkg'],
];
const FREI: readonly Mid[] = ['wake', 'bed', 'sleep', 'steps', 'last', 'sweet', 'kcal'];
const DRIFT: readonly Mid[] = ['bed', 'wake', 'sleep', 'steps'];

const clean = (t: Table, m: Mid, y: Row = t.v[m]) => degroup(detrend(y), t.frei);
const unitOf = (a: Mid, b: Mid) => (MEASURES[a].night && MEASURES[b].night ? 'Nächte' : 'Tage');

/** Paar aus zwei Größen, ohne Rücksicht darauf, wie viele Fragen sonst noch gestellt werden. */
export function pair(t: Table, a: Mid, b: Mid, lag: 0 | 1): Omit<Muster, 'q'> & { same: boolean } {
  const A = MEASURES[a], B = MEASURES[b], X = clean(t, a), Y = shift(clean(t, b), lag), raw = dots(t, a, b, lag), z = relate(X, Y), n = z?.n ?? raw.length;
  const base = { id: `${a}-${b}-${lag}`, kind: 'paar' as const, a, b, lag, frage: frage(a, b, lag), unit: unitOf(a, b), n, need: Math.max(0, NEED - n) };
  if (!z || n < NEED) return { ...base, title: frage(a, b, lag), detail: '', status: 'wenig', p: 1, r: z?.r ?? 0, same: false };
  const at: number[] = []; X.forEach((v, i) => { if (num(v) && num(Y[i])) at.push(i); });
  const slope = theilSen(at.map((i) => X[i]!), at.map((i) => Y[i]!)) * A.per[0], th = thirds(raw), sign = Math.sign(z.r);
  let note: string | undefined;
  if (b === 'steps' && !lag && A.night) { // Gegenprobe: Liegt es nur daran, dass man an dem Tag länger wach war?
    const c = relate(X, clean(t, 'steps', t.v.steps.map((v, i) => { const q = t.v.sleep[i]; return num(v) && num(q) ? (v / (1440 - q)) * 960 : null; })));
    if (z.p < 0.05 && (!c || c.p > 0.05)) note = 'Gegenprobe: Nach kurzen Nächten bist du an dem Tag länger wach. Umgerechnet auf wache Stunden bleibt vom Unterschied wenig übrig.';
  }
  return {
    ...base, title: satz(a, b, lag, z.r), detail: `${A.per[1]}: ${B.diff(slope)}.`, note, status: 'nichts', p: z.p, r: z.r, je: slope, ...(n >= LANG && Math.abs(z.r) < stark(n) ? { klein: true } : {}),
    same: Math.abs(z.r) >= stark(n) && z.r1 * sign >= stark(n) / 2 && z.r2 * sign >= stark(n) / 2 && (!th || (th[2]!.y - th[0]!.y) * sign >= 0),
  };
}

/** Werktage gegen Wochenende, Woche für Woche verglichen. */
function weekend(t: Table, b: Mid): Omit<Muster, 'q'> & { same: boolean } {
  const by = new Map<string, [number[], number[]]>();
  t.days.forEach((d, i) => { const v = t.v[b][i]; if (!num(v)) return; const mo = addDays(d, -((weekday(d) + 6) % 7)); if (!by.has(mo)) by.set(mo, [[], []]); by.get(mo)![t.frei[i] ? 1 : 0].push(v); });
  const d = [...by.values()].filter(([w, f]) => w.length >= 3 && f.length >= 1).map(([w, f]) => median(f) - median(w)), n = d.length, m = n ? median(d) : 0, h = n >> 1;
  const base = { id: `frei-${b}`, kind: 'woche' as const, b, lag: 0 as const, frage: `${MEASURES[b].name} am Wochenende`, unit: 'Wochen', n, need: Math.max(0, WEEKS - n), r: m };
  if (n < WEEKS) return { ...base, title: base.frage, detail: '', status: 'wenig', p: 1, same: false };
  const pos = d.filter((x) => x * m > 0).length, kaum = Math.abs(m) < (KAUM[b] ?? 0);
  return { ...base, title: `Am Wochenende ${MEASURES[b].am(m)}.`, detail: `In ${pos} von ${n} Wochen.`, status: 'nichts', p: signedRank(d), ...(kaum && n >= LANG / 7 ? { klein: true } : {}), same: !kaum && median(d.slice(0, h)) * m > 0 && median(d.slice(h)) * m > 0 };
}

export interface Block { from: string; to: string; mid: number; v: number[] }
/** So viele Wochen schaut die Suche nach einem Wechsel zurück. */
export const WOCHEN = 17;
/** Mediane je sieben Tage, rückwärts ab heute gezählt. */
export function weeks(t: Table, b: Mid, max = WOCHEN): Block[] {
  const out: Block[] = [], n = t.days.length;
  for (let e = n; e > 0 && out.length < max; e -= 7) { const i = Math.max(0, e - 7), v = t.v[b].slice(i, e).filter(num); if (v.length >= 4) out.unshift({ from: t.days[i]!, to: t.days[e - 1]!, mid: median(v), v }); }
  return out;
}
const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
/** "Anfang Dezember" */
export const about = (day: string) => { const d = parseDay(day), n = d.getDate(); return `${n <= 10 ? 'Anfang' : n <= 20 ? 'Mitte' : 'Ende'} ${MON[d.getMonth()]}`; };

/** Verschiebt sich etwas über Wochen? Eine Stufe oder eine Rampe, je nachdem, was besser passt. */
function drift(t: Table, b: Mid): Omit<Muster, 'q'> & { same: boolean } {
  const w = weeks(t, b), y = w.map((q) => q.mid), n = y.length, B = MEASURES[b];
  const base = { id: `verlauf-${b}`, kind: 'verlauf' as const, b, lag: 0 as const, frage: `${B.name} über die Wochen`, unit: 'Wochen', n, need: Math.max(0, WEEKS - n) };
  if (n < WEEKS) return { ...base, title: base.frage, detail: '', status: 'wenig', p: 1, r: 0, same: false };
  const k = change(y), x = y.map((_, i) => i), slope = theilSen(x, y), c = median(y.map((v, i) => v - slope * i)), off = (a: number[], f: (i: number) => number) => a.reduce((s, v, i) => s + Math.abs(v - f(i)), 0);
  // Der Zeitpunkt wird an Wochen gesucht, die Werte davor und danach kommen aus allen Tagen.
  const part = (p: Block[]) => median(p.flatMap((q) => q.v)), vor = part(w.slice(0, k.at)), nach = part(w.slice(k.at)), d = nach - vor, va = median(y.slice(0, k.at)), na = median(y.slice(k.at));
  const step = off(y, (i) => (i < k.at ? va : na)) <= off(y, (i) => c + slope * i);
  return {
    ...base, r: k.r, p: k.p, same: Math.abs(k.r) >= 0.5 && d * k.r > 0, status: 'nichts', ...(step ? { split: k.at } : {}),
    title: step ? `Seit ${about(w[k.at]!.from)} ${B.am(d)} als davor.` : `Seit ${about(w[0]!.from)} ${B.am(slope)}, Woche für Woche.`,
    detail: step ? `${B.fmt(vor)} davor, ${B.fmt(nach)} seitdem.` : `Von ${B.fmt(c)} auf ${B.fmt(c + slope * (n - 1))}.`,
  };
}

/** Alle Fragen auf einmal. "Klar" zuerst, das Deutlichste oben. */
export function findAll(s: State, today: string): { list: Muster[]; t: Table } {
  const t = table(s, today), all = [...PAIRS.map(([a, b, l]) => pair(t, a, b, l ?? natural(a, b))), ...FREI.map((b) => weekend(t, b)), ...DRIFT.map((b) => drift(t, b))];
  const asked = all.filter((m) => m.status !== 'wenig'), q = bh(asked.map((m) => m.p)), rank: Status[] = ['klar', 'hinweis', 'nichts', 'wenig'];
  asked.forEach((m, i) => { m.status = q[i]! <= KLAR && m.same ? 'klar' : q[i]! <= HINWEIS && !m.klein ? 'hinweis' : 'nichts'; if (q[i]! > HINWEIS) delete m.klein; });
  const list = all.map(({ same: _s, ...m }) => ({ ...m, q: m.status === 'wenig' ? 1 : q[asked.findIndex((x) => x.id === m.id)]! }));
  return { list: list.sort((a, b) => rank.indexOf(a.status) - rank.indexOf(b.status) || (a.status === 'wenig' ? a.need - b.need : a.p - b.p)), t };
}

// --- Für die Bilder --------------------------------------------------------------
export interface Dot { x: number; y: number; day: string }
export function dots(t: Table, a: Mid, b: Mid, lag: number): Dot[] {
  const y = shift(t.v[b], lag), out: Dot[] = []; t.v[a].forEach((x, i) => { const q = y[i]; if (num(x) && num(q)) out.push({ x, y: q, day: t.days[i]! }); });
  return out;
}
export interface Third { x0: number; x1: number; y: number; n: number }
/** Unteres, mittleres und oberes Drittel nach x, je mit dem Median von y. */
export function thirds(d: Dot[]): Third[] | null {
  if (d.length < 9) return null;
  const xs = d.map((q) => q.x), a = quantile(xs, 1 / 3), b = quantile(xs, 2 / 3), lo = Math.min(...xs), hi = Math.max(...xs);
  const parts = [d.filter((q) => q.x <= a), d.filter((q) => q.x > a && q.x < b), d.filter((q) => q.x >= b)];
  if (a === b || parts.some((p) => p.length < 3)) return null;
  return parts.map((p, i) => ({ x0: [lo, a, b][i]!, x1: [a, b, hi][i]!, y: median(p.map((q) => q.y)), n: p.length }));
}
export interface Weekday { d: number; y: number; n: number; auffallend: boolean }
/** Median je Wochentag, Montag zuerst. Auffallend ist ein Tag, der Woche für Woche auf derselben Seite vom Rest liegt und sich sichtbar von der Mitte aller Wochentage abhebt. */
export function weekdays(t: Table, b: Mid): Weekday[] {
  const by = new Map<string, { d: number; v: number }[]>();
  t.days.forEach((d, i) => { const v = t.v[b][i]; if (num(v)) { const mo = addDays(d, -((weekday(d) + 6) % 7)); by.set(mo, [...(by.get(mo) ?? []), { d: weekday(d), v }]); } });
  const wk = [...by.values()].filter((w) => w.length >= 4), D = [1, 2, 3, 4, 5, 6, 0];
  const all = D.map((d) => ({ y: t.v[b].filter((v, i): v is number => num(v) && weekday(t.days[i]!) === d), off: wk.flatMap((w) => { const me = w.find((q) => q.d === d); return me ? [me.v - median(w.filter((q) => q !== me).map((q) => q.v))] : []; }) }));
  const q = bh(all.map((x) => (x.off.length >= WEEKS ? signedRank(x.off) : 1))), y = all.map((x) => (x.y.length ? median(x.y) : NaN)), v = t.v[b].filter(num), mitte = median(y.filter((n) => !Number.isNaN(n))), weit = v.length > 6 ? (quantile(v, 0.75) - quantile(v, 0.25)) * 0.3 : Infinity;
  return all.map((x, i) => ({ d: D[i]!, y: y[i]!, n: x.y.length, auffallend: q[i]! <= 0.05 && Math.abs(y[i]! - mitte) >= weit }));
}
export { clock };
