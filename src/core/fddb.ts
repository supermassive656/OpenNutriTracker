// Liest den Tagebuch-Export von fddb.info (CSV, Semikolon, Energie in kJ).
import type { Meal } from './state';
import { uid } from './state';

export interface FddbResult { meals: Meal[]; days: number; skipped: number }

const KJ = 4.184;

function split(line: string, sep: string): string[] {
  const out: string[] = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === sep) { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}

const num = (s: string | undefined): number | undefined => {
  if (!s) return undefined;
  let t = s.replace(/[^\d,.\-]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : undefined;
};

/** "29.12.2026 12:30" oder "2026-12-29 12:30" */
export function parseWhen(s: string): Date | null {
  let m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[ ,T]+(\d{1,2}):(\d{2}))?/.exec(s);
  if (m) return mk(+m[3]!, +m[2]!, +m[1]!, m[4], m[5]);
  m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T]+(\d{1,2}):(\d{2}))?/.exec(s);
  return m ? mk(+m[1]!, +m[2]!, +m[3]!, m[4], m[5]) : null;
}
function mk(y: number, mo: number, d: number, h?: string, mi?: string): Date | null {
  const x = new Date(y, mo - 1, d, h ? +h : 12, mi ? +mi : 0);
  return x.getMonth() === mo - 1 && x.getDate() === d ? x : null;
}

export function parseFddb(text: string): FddbResult {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) throw new Error('Die Datei ist leer.');
  const sep = (lines[0]!.match(/;/g)?.length ?? 0) >= (lines[0]!.match(/,/g)?.length ?? 0) ? ';' : ',';
  const head = split(lines[0]!, sep).map((h) => h.toLowerCase());
  const col = (...names: RegExp[]) => { for (const r of names) { const i = head.findIndex((h) => r.test(h)); if (i >= 0) return i; } return -1; };
  const cWhen = col(/^datum/, /date|zeit/), cName = col(/^bezeichnung/, /name|produkt/);
  const cKj = col(/^kj$/, /^kj(?!.*akt)/), cKcal = col(/^kcal$/, /^kcal(?!.*akt)/, /kalorien/), cProt = col(/protein|eiwei/);
  if (cWhen < 0 || (cKj < 0 && cKcal < 0)) throw new Error('Das sieht nicht nach einem FDDB-Tagebuch aus. Erwartet werden Spalten für Datum und kJ.');
  const meals: Meal[] = []; let skipped = 0; const days = new Set<string>();
  for (const line of lines.slice(1)) {
    const c = split(line, sep), when = parseWhen(c[cWhen] ?? '');
    const kcal = cKcal >= 0 ? num(c[cKcal]) : undefined;
    const e = kcal ?? (cKj >= 0 && num(c[cKj]) != null ? num(c[cKj])! / KJ : undefined);
    // Zeilen ohne Essen sind Sport oder Gewicht.
    if (!when || e == null || e <= 0) { skipped++; continue; }
    const name = (cName >= 0 && c[cName]) || 'FDDB';
    const m: Meal = { id: uid(), t: when.toISOString(), name, kind: e < 260 ? 'snack' : 'mahlzeit', kcal: Math.round(e) };
    const p = cProt >= 0 ? num(c[cProt]) : undefined;
    if (p != null) m.prot = Math.round(p);
    meals.push(m); days.add(when.toDateString());
  }
  return { meals, days: days.size, skipped };
}

/** Fügt Importiertes hinzu, ohne dass zweimal Einlesen doppelt zählt. */
export function addMeals(have: Meal[], add: Meal[]): { meals: Meal[]; added: number } {
  const key = (m: Meal) => `${Math.round(Date.parse(m.t) / 60_000)}|${m.name}|${m.kcal ?? ''}`;
  const seen = new Set(have.map(key));
  const fresh = add.filter((m) => { const k = key(m); if (seen.has(k)) return false; seen.add(k); return true; });
  return { meals: [...have, ...fresh].sort((a, b) => Date.parse(a.t) - Date.parse(b.t)), added: fresh.length };
}
