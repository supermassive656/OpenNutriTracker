// Kleine Schritte. Jede Sache beginnt mit der kleinsten Bewegung, die zählt, und wächst erst, wenn sie klappt.
//  - Dreimal gemacht: eine Größe mehr, danach erst nach fünf und sieben Mal. Wer von selbst mehr macht, kommt schneller hoch.
//  - "Kleiner" gewählt: Ab jetzt ist das die Größe.
//  - Zweimal liegen geblieben: eine Größe weniger.
//  - Auch die kleinste dreimal liegen geblieben: fünf Tage Ruhe, danach in anderer Form.
//  - Tage, an denen der Schritt gar nicht zu sehen war, und freie Tage zählen nicht.
import type { Art, Probe, Spur, State } from './state';
import { MIN, addDays, clock, dayKey, fmtHm, minOfDay } from './time';
import { fastHours, running } from './fast';
import { median } from './stats';

interface Groesse { titel: string; text: string }
/** `formen` sind gleich kleine Anfänge für dieselbe Sache, `mehr` die Größen darüber. */
export const SCHRITTE: Record<Art, { name: string; formen: readonly Groesse[]; mehr: readonly Groesse[] }> = {
  auf: { name: 'Aufstehen', formen: [{ titel: 'Füße auf den Boden.', text: '5 Sekunden.' }], mehr: [] },
  waage: { name: 'Wiegen', formen: [{ titel: 'Auf die Waage.', text: 'Nach der Toilette, vor dem Trinken. 30 Sekunden.' }, { titel: 'Nur draufstellen.', text: 'Barfuß, 30 Sekunden. Die Zahl ist egal.' }], mehr: [] },
  licht: {
    name: 'Licht',
    formen: [{ titel: 'Rollo hoch.', text: 'Sobald du stehst. 10 Sekunden.' }, { titel: 'Ans Fenster stellen.', text: 'Rausschauen, 30 Sekunden.' }, { titel: 'Fenster auf.', text: 'Einmal durchatmen, dann wieder zu.' }],
    mehr: [{ titel: 'Fenster auf, davorstellen.', text: '2 Minuten. Draußen ist es auch bei Wolken viel heller als drinnen.' }, { titel: 'Schuhe an, raus.', text: 'Einmal um den Block, 5 Minuten.' }, { titel: 'Raus ans Licht.', text: '20 Minuten. Das stellt die innere Uhr.' }],
  },
  foto: { name: 'Teller fotografieren', formen: [{ titel: 'Foto vom Teller.', text: 'Vor dem ersten Bissen. 5 Sekunden.' }, { titel: 'Foto vom leeren Teller.', text: 'Danach zählt auch. 5 Sekunden.' }], mehr: [] },
  kueche: { name: 'Küche zu', formen: [{ titel: 'Zähne putzen.', text: 'Nach dem letzten Bissen. 2 Minuten, dann ist die Küche zu.' }, { titel: 'Küchenlicht aus.', text: 'Tür zu, 5 Sekunden.' }], mehr: [] },
  schirm: { name: 'Bildschirm aus', formen: [{ titel: 'Handy ans Kabel, weg vom Bett.', text: '30 Sekunden.' }, { titel: 'Flugmodus an.', text: 'Ein Tipp. Der Wecker klingelt trotzdem.' }], mehr: [{ titel: 'Bildschirm aus.', text: 'Alle, auch den großen.' }] },
  gehen: { name: 'Gehen', formen: [{ titel: 'Schuhe an.', text: 'Den Rest entscheidest du an der Tür.' }, { titel: 'Einmal die Treppe runter und rauf.', text: '2 Minuten.' }], mehr: [{ titel: 'Einmal um den Block.', text: '5 Minuten.' }, { titel: 'Eine Runde draußen.', text: '20 Minuten.' }] },
};
export const groessen = (a: Art) => 1 + SCHRITTE[a].mehr.length;

/** Silvester oder von Hand freigegeben: Diese Nacht wird nicht gewertet, und am Morgen danach gibt es kein Ziel. `frei: false` heißt: zählt trotz Silvester. */
export const freieNacht = (s: Pick<State, 'marks'>, day: string) => s.marks[day]?.frei ?? day.endsWith('-12-31');
export const freierTag = (s: Pick<State, 'marks'>, day: string) => !!s.marks[day]?.frei;

export interface Gang { g: number; form: number; ruht?: string }
/** Welche Größe heute dran ist, aus dem Verlauf gerechnet. */
export function gang(s: Pick<State, 'spur' | 'marks'>, a: Art, today: string): Gang {
  const max = groessen(a) - 1; let g = 0, gut = 0, weg = 0, form = 0, ruht: string | undefined;
  for (let i = 60; i >= 1; i--) {
    const d = addDays(today, -i), p = s.spur[d]?.s?.[a];
    if (!p || freierTag(s, d) || (a === 'schirm' && freieNacht(s, d))) continue;
    if (p.n >= 0) {
      weg = 0; ruht = undefined;
      if (p.n < p.g) { g = p.n; gut = 1; } else { gut += p.n > p.g ? 2 : 1; if (gut >= 3 + 2 * g && g < max) { g++; gut = 0; } }
    } else {
      gut = 0; weg++;
      if (g > 0 && weg >= 2) { g--; weg = 0; } else if (g === 0 && weg >= 3) { ruht = addDays(d, 6); form++; weg = 0; }
    }
  }
  return { g, form: form % SCHRITTE[a].formen.length, ...(ruht && today < ruht ? { ruht } : {}) };
}

export interface Angebot { art: Art; g: number; titel: string; text: string; mehr: boolean; kleiner: boolean }
/** Was von dieser Sache jetzt zu tun wäre. Nach einem "Gemacht" höchstens eine Größe mehr, freiwillig. */
export function angebot(s: Pick<State, 'spur' | 'marks'>, day: string, a: Art, trotzdem = false): Angebot | null {
  const p = s.spur[day]?.s?.[a], x = gang(s, a, day), n = groessen(a);
  if (p?.r === 'nein' || p?.r === 'reicht' || (x.ruht && !p && !trotzdem)) return null;
  const mk = (g: number, mehr: boolean): Angebot => ({ art: a, g, ...(g === 0 ? SCHRITTE[a].formen[x.form]! : SCHRITTE[a].mehr[g - 1]!), mehr, kleiner: !mehr && g > 0 });
  if (p && p.n >= 0) return p.n + 1 < n && p.n <= x.g ? mk(p.n + 1, true) : null;
  return mk(Math.max(0, Math.min(p?.k ?? x.g, n - 1)), false);
}

const probe = (s: State, day: string, a: Art, min: number): Probe => s.spur[day]?.s?.[a] ?? { z: min, g: gang(s, a, day).g, n: -1 };
const lege = (s: State, day: string, a: Art, p: Probe): State => { const d: Spur = s.spur[day] ?? {}; return { ...s, spur: { ...s.spur, [day]: { ...d, s: { ...d.s, [a]: p } } } }; };

/** Merkt sich, dass dieser Schritt heute zu sehen war. */
export function gezeigt(s: State, now: Date, a: Art): State { const day = dayKey(now); return s.spur[day]?.s?.[a] ? s : lege(s, day, a, probe(s, day, a, minOfDay(now))); }
/** Angeboten, aber nicht beantwortet, zum Beispiel als Mitteilung. */
export const verpasst = (s: State, day: string, a: Art): State => lege(s, day, a, probe(s, day, a, 0));
/** Gemacht in Größe g, "Reicht", "Heute nicht" oder "Kleiner". */
export function antwort(s: State, now: Date, a: Art, r: 'ja' | 'reicht' | 'nein' | 'kleiner', g = 0): State {
  const day = dayKey(now), t = minOfDay(now), p = probe(s, day, a, t);
  return lege(s, day, a, r === 'kleiner' ? { ...p, k: Math.max(0, g - 1) } : r === 'ja' ? { ...p, n: Math.max(p.n, g), r, t } : { ...p, r, t: p.n >= 0 ? p.t : t });
}

/** Was heute schon geschafft ist, in der Reihenfolge des Tages. Nur echte Dinge, nichts fürs bloße Öffnen. */
export function siege(s: State, now: Date): string[] {
  const day = dayKey(now), m = s.marks[day] ?? {}, p = s.spur[day]?.s ?? {}, out: string[] = [], f = running(s), t = now.getTime();
  if (m.up) out.push(`auf ${clock(m.up)}`);
  if ((p.licht?.n ?? -1) >= 0 || m.out) out.push((p.licht?.n ?? 0) >= 2 || m.out ? 'draußen' : 'Licht');
  if (s.weights.some((w) => dayKey(w.t) === day)) out.push('gewogen');
  const voll = s.fasts.find((x) => x.end && dayKey(x.end) === day && fastHours(x) >= x.goal - 1 / 60);
  if (voll || (f && t - Date.parse(f.start) >= f.goal * 60 * MIN)) out.push('Fasten voll');
  const essen = s.meals.filter((x) => dayKey(x.t) === day).length; if (essen) out.push(essen === 1 ? 'Essen eingetragen' : `${essen}-mal eingetragen`);
  if ((p.gehen?.n ?? -1) >= 0) out.push(p.gehen!.n ? 'gegangen' : 'Schuhe an');
  if ((p.kueche?.n ?? -1) >= 0) out.push('Küche zu');
  if ((p.schirm?.n ?? -1) >= 0) out.push('Handy weg');
  return out;
}

export interface Bilanz { art: Art; an: number; ja: number; um: string | null; ruht: boolean }
/** Was bei dieser Person klappt: wie oft angeboten, wie oft gemacht, meist um wie viel Uhr. */
export function bilanz(s: Pick<State, 'spur' | 'marks'>, today: string, tage = 21): Bilanz[] {
  const by = new Map<Art, { an: number; t: number[]; ja: number }>();
  for (let i = tage; i >= 1; i--) for (const [a, p] of Object.entries(s.spur[addDays(today, -i)]?.s ?? {}) as [Art, Probe][]) { const x = by.get(a) ?? { an: 0, ja: 0, t: [] }; x.an++; if (p.n >= 0) { x.ja++; if (p.t != null) x.t.push(p.t); } by.set(a, x); }
  return [...by].map(([art, x]) => ({ art, an: x.an, ja: x.ja, um: x.t.length ? fmtHm(Math.round((median(x.t) + 300) / 10) * 10) : null, ruht: !!gang(s, art, today).ruht })).sort((a, b) => b.ja / b.an - a.ja / a.an || b.an - a.an);
}

/** Wann die App an den letzten Tagen meist zum ersten Mal aufging, Minuten ab 5 Uhr. */
export function meistAuf(s: Pick<State, 'spur'>, today: string): number | null {
  const v: number[] = []; for (let i = 1; i <= 10; i++) { const a = s.spur[addDays(today, -i)]?.auf; if (a?.length) v.push(Math.min(...a)); }
  return v.length >= 3 ? median(v) : null;
}
/** Die App ist aufgegangen, oder eine Seite wurde angesehen. */
export function benutzt(s: State, now: Date, wo?: string): State {
  if (!s.nutzung) return s;
  const day = dayKey(now), d = s.spur[day] ?? {}, m = minOfDay(now), a = d.auf ?? [];
  if (wo) return { ...s, spur: { ...s.spur, [day]: { ...d, wo: { ...d.wo, [wo]: (d.wo?.[wo] ?? 0) + 1 } } } };
  return a.length >= 80 || m - (a[a.length - 1] ?? -99) < 3 ? s : { ...s, spur: { ...s.spur, [day]: { ...d, auf: [...a, m] } } };
}
