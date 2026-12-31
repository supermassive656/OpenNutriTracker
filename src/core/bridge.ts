// Verbindung zwischen App und Claude.
// Drei Wege, alle über denselben Inhalt:
//  1. Text kopieren oder teilen (geht ohne Einrichtung)
//  2. Einrichtungsdatei / Änderung einfügen
//  3. privates GitHub-Repo (siehe sync.ts)
import type { State } from './state';
import { hydrate, merge } from './state';
import { addDays, clock, dayKey, fmtDay, fmtDur, fmtHm, int, kg } from './time';
import { daily, house, outlook, trendAt } from './trend';
import { dayComplete, estimateBurn, intakeByDay } from './burn';
import { fastDays } from './fast';
import { nights, sleepStats } from './sleep';
import { AUSGANG, KURSE, dabei, lage, stand, wertText } from './kurs';
import { SCHRITTE, bilanz, meistAuf } from './schritt';

/** Lesbare Zusammenfassung der letzten Wochen, zum Einfügen in einen Chat. */
export function summary(s: State, now: Date, days = 28): string {
  const today = dayKey(now), from = addDays(today, -(days - 1));
  const L: string[] = [`# Stand aus meiner App, ${fmtDay(today)} ${clock(now)}`];
  const pts = daily(s.weights), tr = trendAt(today, pts);
  const last = pts[pts.length - 1];
  if (last && tr) {
    const h = house(s.profile.startKg, s.profile.goalKg, tr.kg, null), o = outlook(pts, today, s.profile.goalKg);
    L.push(`Gewicht: zuletzt ${kg(last.kg)} kg (${fmtDay(last.day)}), Trend ${kg(tr.kg)} kg, seit Start ${kg(-h.lost)} kg, bis Ziel noch ${kg(h.left)} kg.`);
    if (o) L.push(`Tempo: ${kg(o.perWeek, 2)} kg pro Woche${o.sure ? '' : ' (noch unsicher)'}.`);
    L.push('Messungen: ' + pts.filter((p) => p.day >= from).map((p) => `${p.day.slice(5)} ${kg(p.kg)}`).join(', '));
  } else L.push('Gewicht: noch keine Messung.');
  const b = estimateBurn(s, today);
  L.push(b.share > 0
    ? `Verbrauch: ${int(b.kcal)} kcal ± ${int(b.sd)} (eigene Messung zählt ${Math.round(b.share * 100)} %, ${b.days} vollständige Tage).`
    : `Verbrauch: Startwert ${int(b.prior)} kcal, noch nicht gemessen.`);
  const kc = intakeByDay(s.meals), ks = [...kc].filter(([d]) => d >= from).sort();
  if (ks.length) L.push('Kalorien: ' + ks.map(([d, k]) => `${d.slice(5)} ${Math.round(k)}${dayComplete(s, d, k, today) ? '' : '?'}`).join(', ') + ' (? = Tag unvollständig)');
  const f = fastDays(s.fasts, today, days).filter((x) => x.h > 0);
  if (f.length) L.push('Fasten (h): ' + f.map((x) => `${x.day.slice(5)} ${kg(x.h)}`).join(', '));
  const st = sleepStats(nights(s.sleep, today, days));
  if (st) L.push(`Schlaf: Ø ${fmtDur(st.avg)}, ein um ${fmt18(st.bed)}, auf um ${fmt18(st.wake)} (Median, ${st.n} Nächte). Aufstehziel ${s.plan.wake.now}, später ${s.plan.wake.goal}.`);
  const steps = Object.entries(s.steps).filter(([d]) => d >= from && d < today);
  if (steps.length) L.push(`Schritte: Ø ${int(steps.reduce((a, [, n]) => a + n, 0) / steps.length)} am Tag.`);
  const k = s.kurs;
  if (k) {
    const d = dabei(s, today), m = KURSE[k.id].mess;
    L.push(`Kurs: ${KURSE[k.id].name} (Hebel ${k.hebel}${k.selbst ? ', selbst gewählt' : ''}) seit ${fmtDay(k.seit)}, gemacht an ${d.mit} von ${d.tage} Tagen${stand(s, today) ? `, ${stand(s, today)}` : ''}.${m ? ` Zu Beginn ${wertText(m, k.vorher)}, jetzt ${wertText(m, lage(s, today)[m])}.` : ''}`);
    if (k.log.length) L.push('Kurse davor: ' + k.log.slice(-6).map((x) => `${KURSE[x.id].name}/${x.hebel} ${x.von.slice(5)} bis ${x.bis.slice(5)} ${AUSGANG[x.warum]}`).join('; ') + '.');
  }
  const kl = bilanz(s, today, days); if (kl.length) L.push('Kleine Schritte: ' + kl.map((x) => `${SCHRITTE[x.art].name} ${x.ja} von ${x.an}${x.um ? `, meist ${x.um}` : ''}${x.ruht ? ', macht Pause' : ''}`).join('; ') + '.');
  const nz = Object.entries(s.spur).filter(([d, x]) => d >= from && x.auf?.length), erst = meistAuf(s, today);
  if (nz.length) { const wo = new Map<string, number>(); for (const [, x] of nz) for (const [w, n] of Object.entries(x.wo ?? {})) wo.set(w, (wo.get(w) ?? 0) + n); L.push(`App offen an ${nz.length} Tagen${erst != null ? `, zuerst meist gegen ${fmtHm(Math.round((erst + 300) / 10) * 10)}` : ''}. Seiten: ${[...wo].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([w, n]) => `${w} ${n}`).join(', ')}.`); }
  if (s.focus) L.push(`Schritt der Woche: ${s.focus.text}${s.focus.done ? ' (geschafft)' : ''}.`);
  const wish = s.notes.filter((n) => n.kind === 'wunsch' && !n.done);
  if (wish.length) L.push('Wünsche an die App:\n' + wish.map((n) => `- ${n.text}`).join('\n'));
  return L.join('\n');
}
const fmt18 = (m: number) => { const x = (m + 18 * 60) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(Math.round(x % 60)).padStart(2, '0')}`; };

/** Vollständiger Stand ohne Schlüssel und Fotos: das ist, was das Handy verlässt. */
export function shareable(s: State): Record<string, unknown> {
  const { scale: _scale, sync: _sync, meals, ...rest } = s;
  return { ...rest, meals: meals.map(({ photo: _p, ...m }) => m) };
}

const LISTS = ['weights', 'meals', 'sleep', 'fasts', 'notes', 'training', 'foods'] as const;

/**
 * Wendet eine Einrichtung oder Änderung an. Verlaufslisten werden ergänzt,
 * nie gelöscht: Eine fehlerhafte Datei darf keine Daten kosten.
 */
export function applyPatch(s: State, patch: unknown, today: string): State {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('Das ist keine Einrichtungsdatei.');
  const p = { ...(patch as Record<string, unknown>) };
  const lists: Record<string, unknown[]> = {};
  for (const k of LISTS) if (Array.isArray(p[k])) { lists[k] = p[k] as unknown[]; delete p[k]; }
  delete p.v; delete p.kind;
  const out = merge(s, p) as unknown as Record<string, unknown>;
  for (const [k, add] of Object.entries(lists)) {
    const have = (s as unknown as Record<string, unknown[]>)[k] ?? [];
    const id = (x: unknown) => { const o = x as Record<string, unknown>; return String(k === 'sleep' ? o.wake : k === 'fasts' ? o.start : k === 'foods' || k === 'notes' || k === 'meals' ? (o.id ?? o.t) : o.t); };
    const m = new Map(have.map((x) => [id(x), x]));
    for (const x of add) m.set(id(x), k === 'foods' || k === 'meals' ? { ...(m.get(id(x)) as object | undefined), ...(x as object) } : x);
    out[k] = [...m.values()];
  }
  return hydrate(out, today);
}

/** Nimmt JSON, "panelka1:"-Code oder Text mit einem JSON-Block darin. */
export function readPatch(text: string): unknown {
  let t = text.trim().replace(/^\uFEFF/, '');
  const code = /panelka1:([A-Za-z0-9+/=_-]+)/.exec(t);
  if (code) {
    const b = atob(code[1]!.replace(/-/g, '+').replace(/_/g, '/'));
    t = new TextDecoder().decode(Uint8Array.from(b, (c) => c.charCodeAt(0)));
  } else {
    const fence = /```(?:json)?\s*([\s\S]*?)```/.exec(t);
    if (fence) t = fence[1]!;
    const a = t.indexOf('{'), z = t.lastIndexOf('}');
    if (a < 0 || z <= a) throw new Error('Darin steckt keine Einrichtung.');
    t = t.slice(a, z + 1);
  }
  try { return JSON.parse(t); } catch { throw new Error('Die Einrichtung ist beschädigt. Kopier sie bitte noch einmal vollständig.'); }
}
