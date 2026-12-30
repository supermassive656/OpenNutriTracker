// Zeitrechnung. Ein "Tag" endet hier nicht um Mitternacht, sondern um 5 Uhr früh:
// Wer um 2 Uhr noch wach ist, ist noch im alten Tag.

export const DAY_START_MIN = 5 * 60;
export const MIN = 60_000;
export const DAY_MS = 86_400_000;

const p2 = (n: number) => String(n).padStart(2, '0');

/** "12:30" -> 750 */
export function hm(s: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return NaN;
  const h = +m[1]!, mi = +m[2]!;
  return h < 24 && mi < 60 ? h * 60 + mi : NaN;
}

/** 750 -> "12:30", auch für Werte außerhalb von 0..1439 */
export function fmtHm(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${p2(Math.floor(m / 60))}:${p2(m % 60)}`;
}

export function clock(d: Date | string | number): string {
  const x = new Date(d);
  return `${p2(x.getHours())}:${p2(x.getMinutes())}`;
}

export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

/** Logischer Tag eines Zeitpunkts, "2026-12-30". */
export function dayKey(d: Date | string | number, startMin = DAY_START_MIN): string {
  const x = new Date(d);
  // Über Kalenderfelder statt Millisekunden, damit die Zeitumstellung nichts verschiebt.
  const before = x.getHours() * 60 + x.getMinutes() < startMin;
  return dateKey(new Date(x.getFullYear(), x.getMonth(), x.getDate() - (before ? 1 : 0)));
}

export function parseDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
}

export function addDays(key: string, n: number): string {
  const d = parseDay(key);
  return dateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}

/** Ganze Kalendertage von a nach b. */
export function daysBetween(a: string, b: string): number {
  const x = parseDay(a), y = parseDay(b);
  return Math.round((Date.UTC(y.getFullYear(), y.getMonth(), y.getDate())
    - Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / DAY_MS);
}

/** Uhrzeit innerhalb eines logischen Tages. 00:15 gehört zum Ende des Tages. */
export function atDay(key: string, time: string | number, startMin = DAY_START_MIN): Date {
  const m = typeof time === 'number' ? time : hm(time);
  const d = parseDay(key);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + (m < startMin ? 1 : 0), Math.floor(m / 60), m % 60);
}

/** Minuten seit Beginn des logischen Tages, 0..1439 */
export function minOfDay(d: Date | string | number, startMin = DAY_START_MIN): number {
  const x = new Date(d);
  return (x.getHours() * 60 + x.getMinutes() - startMin + 1440) % 1440;
}

export function weekday(key: string): number {
  return parseDay(key).getDay();
}

export const WD_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const WD_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
/** "heute", "morgen", "gestern", sonst der Wochentag. Zählt Kalendertage, denn so redet man über Uhrzeiten. */
export function dayWord(d: Date, now: Date): string {
  const n = daysBetween(dateKey(now), dateKey(d));
  return n === 0 ? 'heute' : n === 1 ? 'morgen' : n === -1 ? 'gestern' : WD_LONG[d.getDay()]!;
}
const MON = ['Jan', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sept', 'Okt', 'Nov', 'Dez'];

export function fmtDay(key: string): string {
  const d = parseDay(key);
  return `${WD_SHORT[d.getDay()]} ${d.getDate()}. ${MON[d.getMonth()]}`;
}
export function fmtDate(key: string): string {
  const d = parseDay(key);
  return `${d.getDate()}. ${MON[d.getMonth()]}`;
}
export function fmtMonth(d: Date): string {
  return `${MON[d.getMonth()]} ${d.getFullYear()}`;
}

/** 95 -> "1 h 35", 40 -> "40 Min" */
export function fmtDur(min: number): string {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m} Min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${p2(r)}` : `${h} h`;
}

export const kg = (n: number, digits = 1) => n.toFixed(digits).replace('.', ',');
export const int = (n: number) => Math.round(n).toLocaleString('de-DE');
