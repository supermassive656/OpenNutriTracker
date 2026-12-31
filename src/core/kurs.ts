// Der Kurs: Die App sucht den einen Engpass, fordert nur dafür etwas und lässt den Rest ruhen.
//  - Der Engpass kommt aus den Messwerten der letzten Tage, das Dringendste zuerst.
//  - Zu jedem Kurs gibt es mehrere Hebel. Nach sieben Tagen wird verglichen, beim zweiten Anlauf später:
//      nicht gemacht            -> kam nicht an, nächster Hebel (kleiner wird es schon vorher, siehe schritt.ts)
//      gemacht, hat sich bewegt -> weiter so
//      gemacht, nicht eindeutig -> eine Woche länger, dann nächster Hebel
//  - Ziele beginnen dort, wo man gerade ist, und wandern in Viertelstunden.
import type { Art, Ausgang, Kurs, KursId, KursLog, Plan, State } from './state';
import { DAY_START_MIN, MIN, addDays, dayKey, daysBetween, fmtDur, fmtHm, hm, int, kg, minOfDay } from './time';
import { nights } from './sleep';
import type { Night } from './sleep';
import { daily, outlook } from './trend';
import { median } from './stats';
import { SCHRITTE, angebot, freieNacht, freierTag, gang, verpasst } from './schritt';

type Mess = 'bett' | 'dauer' | 'spaet' | 'schritte' | 'tempo';
interface Hebel { id: string; name: string; fordert: readonly Art[] }
interface KursArt { name: string; mess: Mess | null; hebel: readonly Hebel[]; essen: boolean; ruht: string }
/** Das Dringendste zuerst. `essen`: ob die App nach Mahlzeiten fragt. */
export const KURSE: Record<KursId, KursArt> = {
  wieder: { name: 'Wieder rein', mess: null, hebel: [{ id: 'eins', name: 'eine Sache', fordert: ['waage'] }], essen: false, ruht: 'Alles außer dieser einen Sache' },
  schlaf: { name: 'Mehr schlafen', mess: 'dauer', hebel: [{ id: 'abend', name: 'der Abend', fordert: ['schirm'] }, { id: 'morgen', name: 'der Morgen', fordert: ['licht'] }], essen: false, ruht: 'Aufstehziel, Essen eintragen, Training' },
  rhythmus: { name: 'Früher schlafen', mess: 'bett', hebel: [{ id: 'morgen', name: 'der Morgen', fordert: ['auf', 'licht'] }, { id: 'abend', name: 'der Abend', fordert: ['schirm', 'auf'] }, { id: 'essen', name: 'das Essen', fordert: ['kueche', 'auf'] }], essen: false, ruht: 'Essen eintragen, Snack, Training' },
  kueche: { name: 'Küche früher zu', mess: 'spaet', hebel: [{ id: 'zaehne', name: 'Zähne putzen', fordert: ['kueche'] }, { id: 'teller', name: 'Fotos vom Teller', fordert: ['foto', 'kueche'] }], essen: true, ruht: 'Training' },
  gehen: { name: 'Mehr gehen', mess: 'schritte', hebel: [{ id: 'tuer', name: 'Schuhe an', fordert: ['gehen'] }, { id: 'licht', name: 'der Vormittag', fordert: ['licht', 'gehen'] }], essen: false, ruht: 'Essen eintragen, Snack' },
  steht: { name: 'Gewicht bewegen', mess: 'tempo', hebel: [{ id: 'teller', name: 'Fotos vom Teller', fordert: ['foto'] }, { id: 'zaehne', name: 'Zähne putzen', fordert: ['kueche'] }, { id: 'tuer', name: 'Schuhe an', fordert: ['gehen'] }], essen: true, ruht: 'Training' },
  laeuft: { name: 'Kurs halten', mess: null, hebel: [{ id: 'halten', name: 'nichts ändern', fordert: ['auf', 'licht'] }], essen: true, ruht: '' },
};
export const RANG = Object.keys(KURSE) as KursId[];

// --- Lage -----------------------------------------------------------------
export interface Lage {
  naechte: Night[];           // die letzten fünf gewerteten Nächte aus neun Tagen
  dauer: number | null;       // Median Schlafdauer, Minuten
  kurz: number;               // wie viele davon unter 5 h 30
  bett: number | null;        // Median Einschlafzeit, Minuten ab 18 Uhr
  wach: number | null;        // Median Aufwachzeit, Minuten ab 18 Uhr
  spaet: number;              // Tage der letzten Woche mit Essen nach 22 Uhr
  schritte: number | null;    // Median der letzten fünf ganzen Tage
  sonst: number | null;       // Median der vier Wochen davor
  tempo: number | null;       // Kilo pro Woche, bei mindestens acht Messungen in vier Wochen
  luecke: number;             // Tage seit dem letzten eigenen Eintrag
  knapp: [number, number] | null; // kurze Nächte unter 5 h 30 in zwei Wochen und wie viele gemessen sind, wenn sie am Aufstehen liegen und nicht am Einschlafen
}
const s18 = (t: string) => (hm(t) + 360) % 1440, zeit = (m: number) => fmtHm(m + 1080), med = (a: number[]) => (a.length ? median(a) : null), ab15 = (m: number) => Math.floor(m / 15) * 15;
const NACHTS = 22 * 60 - DAY_START_MIN;

export function lage(s: State, today: string): Lage {
  const naechte = nights(s.sleep, today, 9).filter((n): n is Night => !!n && !freieNacht(s, addDays(n.day, -1))).slice(-5);
  const spaet = new Set<string>(), seit = addDays(today, -7), nachts = (t: string) => { const d = dayKey(t); if (d >= seit && d < today && !freierTag(s, d) && !freieNacht(s, d) && minOfDay(t) >= NACHTS) spaet.add(d); };
  for (const m of s.meals) nachts(m.t); for (const f of s.fasts) { nachts(f.start); if (f.end) nachts(f.end); }
  const st = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => s.steps[addDays(today, -(a + i))] ?? 0).filter((x) => x >= 1000), jetzt = st(1, 5), davor = st(6, 33), pts = daily(s.weights);
  const eigen = [...s.weights.filter((w) => w.src === 'waage' || w.src === 'hand').map((w) => w.t), ...s.meals.filter((m) => !m.id.startsWith('hc-')).map((m) => m.t), ...s.fasts.flatMap((f) => [f.start, ...(f.end ? [f.end] : [])]), ...s.notes.map((n) => n.t)].map((t) => dayKey(t));
  for (const [d, x] of Object.entries(s.spur)) if (Object.values(x.s ?? {}).some((p) => p.n >= 0)) eigen.push(d);
  const zuletzt = eigen.filter((d) => d <= today).sort().at(-1);
  const zwei = nights(s.sleep, today, 14).filter((n): n is Night => !!n && !freieNacht(s, addDays(n.day, -1))), kurze = zwei.filter((n) => n.min < 330), lange = zwei.filter((n) => n.min >= 330), mitte = (a: Night[], k: 'bed' | 'wake') => median(a.map((n) => n[k]));
  return {
    naechte, dauer: med(naechte.map((n) => n.min)), kurz: naechte.filter((n) => n.min < 330).length, bett: med(naechte.map((n) => n.bed)), wach: med(naechte.map((n) => n.wake)),
    spaet: spaet.size, schritte: jetzt.length >= 3 ? med(jetzt) : null, sonst: davor.length >= 14 ? med(davor) : null,
    tempo: pts.filter((p) => p.day > addDays(today, -28)).length >= 8 ? outlook(pts, today, s.profile.goalKg)?.perWeek ?? null : null,
    luecke: zuletzt ? daysBetween(zuletzt, today) : 0,
    knapp: kurze.length >= 4 && lange.length >= 3 && mitte(lange, 'wake') - mitte(kurze, 'wake') >= 60 && Math.abs(mitte(lange, 'bed') - mitte(kurze, 'bed')) < 90 ? [kurze.length, zwei.length] : null,
  };
}

/** Acht Stunden vor dem eigenen Aufstehziel. */
export const zielBett = (p: Plan) => (s18(p.wake.goal) - 480 + 1440) % 1440;

/** Das Dringendste, was die Zahlen gerade zeigen. */
export function engpass(s: State, l: Lage): KursId {
  if (l.luecke >= 3) return 'wieder';
  if (s.modules.schlaf && l.naechte.length >= 3) {
    if (l.dauer! < 360 || l.kurz >= 3) return 'schlaf';
    if (l.bett! > zielBett(s.plan) + 120) return 'rhythmus';
  }
  if (l.spaet >= 3) return 'kueche';
  if (l.schritte != null && l.sonst != null && l.schritte < 0.65 * l.sonst) return 'gehen';
  if (s.modules.waage && l.tempo != null && l.tempo > -0.15) return 'steht';
  return 'laeuft';
}
/** Weit genug weg vom Problem, damit der Kurs nicht an der Grenze hin und her springt. */
export function geschafft(s: State, id: KursId, l: Lage): boolean {
  switch (id) {
    case 'wieder': return l.luecke <= 1;
    case 'schlaf': return l.naechte.length >= 2 && l.dauer! >= 400 && l.kurz <= 1;
    case 'rhythmus': return l.naechte.length >= 2 && l.bett! <= zielBett(s.plan) + 60;
    case 'kueche': return l.spaet <= 1;
    case 'gehen': return l.schritte != null && l.sonst != null && l.schritte >= 0.9 * l.sonst;
    case 'steht': return l.tempo != null && l.tempo <= -0.25;
    case 'laeuft': return true;
  }
}
/** Zu diesem Kurs kommen keine Zahlen mehr, zum Beispiel weil die Uhr liegen blieb oder der Bereich aus ist. Das ist kein Erfolg, aber auch kein Grund, daran festzuhalten. */
export const stumm = (s: State, id: KursId, l: Lage): boolean => (id === 'schlaf' || id === 'rhythmus' ? !s.modules.schlaf || l.naechte.length < 2 : id === 'gehen' ? l.schritte == null || l.sonst == null : id === 'steht' && (!s.modules.waage || l.tempo == null));
const messwert = (l: Lage, m: Mess | null): number | null => (m ? l[m] : null);

export interface Urteil { vorher: number | null; nachher: number | null; u: 'besser' | 'gleich' | 'unklar' }
/** Hat sich seit dem Hebel etwas bewegt? Nächte schwanken stark, darum zählt nur ein Abstand, der größer ist als das Rauschen. */
export function urteil(s: State, today: string, l: Lage): Urteil {
  const k = s.kurs!, m = KURSE[k.id].mess, ab = daysBetween(k.ab, today), offen: Urteil = { vorher: k.vorher, nachher: messwert(l, m), u: 'unklar' };
  if (m !== 'bett' && m !== 'dauer') {
    const a = k.vorher, b = offen.nachher; if (a == null || b == null) return offen;
    return { ...offen, u: (m === 'spaet' ? b < a : m === 'schritte' ? b >= a * 1.1 : b <= a - 0.15) ? 'besser' : 'gleich' };
  }
  const wert = (bis: string, n: number) => nights(s.sleep, bis, n).filter((q): q is Night => !!q && !freieNacht(s, addDays(q.day, -1))).map((q) => (m === 'bett' ? -q.bed : q.min));
  const vor = wert(k.ab, 12).slice(-7), nach = wert(today, Math.min(ab, 14)); if (vor.length < 3 || nach.length < 4) return offen;
  const streu = (a: number[]) => { const x = median(a); return Math.max(20, 1.4826 * median(a.map((v) => Math.abs(v - x)))); }, a = median(vor), b = median(nach), d = b - a, fehler = 1.25 * Math.sqrt(streu(vor) ** 2 / vor.length + streu(nach) ** 2 / nach.length);
  return { vorher: Math.abs(a), nachher: Math.abs(b), u: d >= Math.max(20, (ab >= 14 ? 0.84 : 1.28) * fehler) ? 'besser' : d < 5 || ab >= 14 ? 'gleich' : 'unklar' };
}

// --- Wechsel --------------------------------------------------------------
export interface Fund { id: string; status: string; r: number; n?: number; je?: number }
/** Zeigen die eigenen Muster klar auf einen Hebel, kommt der zuerst. */
function erster(id: KursId, funde: readonly Fund[]): string {
  const klar = (x: string) => funde.some((f) => f.id === x && f.status === 'klar' && f.r > 0);
  if (id === 'rhythmus' && klar('last-bed-1')) return 'essen';
  return KURSE[id].hebel[0]!.id;
}
const hebelVon = (k: Pick<Kurs, 'id' | 'hebel'>) => KURSE[k.id].hebel.find((h) => h.id === k.hebel) ?? KURSE[k.id].hebel[0]!;
const eintrag = (k: Pick<Kurs, 'id' | 'hebel' | 'ab' | 'vorher'>, today: string, l: Lage, warum: Ausgang, w?: Urteil): KursLog => ({ id: k.id, hebel: k.hebel, von: k.ab, bis: today, vorher: w ? w.vorher : k.vorher, nachher: w ? w.nachher : messwert(l, KURSE[k.id].mess), warum });

/** Aufstehziel und Bildschirm-Schluss dorthin holen, wo man gerade ist. Von dort geht es in Viertelstunden zum eigenen Ziel. */
function holeZiele(p: Plan, l: Lage, today: string): Plan {
  let q = p;
  if (l.wach != null && l.wach > s18(p.wake.now) + 20) { const now = zeit(ab15(l.wach)); q = { ...q, wake: { ...q.wake, now, from: now, step: 15, need: 2, since: today } }; }
  if (l.bett != null && l.bett > s18(p.screensOff) + 75) q = { ...q, screensOff: zeit(ab15(l.bett - 45)), schirm: { ziel: p.schirm?.ziel ?? p.screensOff, seit: today } };
  return q;
}
/** Setzt einen Kurs, von Hand oder von selbst. */
export function setzeKurs(s: State, today: string, id: KursId, l: Lage, o: { hebel?: string; warum?: Ausgang; selbst?: boolean; funde?: readonly Fund[]; urteil?: Urteil } = {}): State {
  // "Wieder rein" ist nur ein Zwischenstopp: Der Kurs davor bleibt gemerkt und kommt erst ins Protokoll, wenn er wirklich endet.
  const k = s.kurs, alt = k?.id === 'wieder' ? k.davor : k, hebel = o.hebel ?? erster(id, o.funde ?? []), stopp = id === 'wieder' && alt;
  // `neu` zeigt die Karte auf "Heute". Ganz am Anfang ohne Engpass gibt es nichts zu melden.
  return {
    ...s, plan: id === 'schlaf' || id === 'rhythmus' ? holeZiele(s.plan, l, today) : s.plan,
    kurs: { id, hebel, seit: alt?.id === id ? alt.seit : today, ab: today, vorher: messwert(l, KURSE[id].mess), ...(id !== 'laeuft' || k ? { neu: true } : {}),
      ...(o.selbst ? { selbst: true } : {}), ...(stopp ? { davor: { id: alt.id, hebel: alt.hebel, seit: alt.seit, ab: alt.ab, vorher: alt.vorher, ...(alt.selbst ? { selbst: true } : {}) } } : {}), log: [...(k?.log ?? []), ...(alt && !stopp ? [eintrag(alt, today, l, o.warum ?? 'dringender', o.urteil)] : [])].slice(-40) },
  };
}

/** Von Hand gewählt. Derselbe Kurs läuft einfach weiter. */
export function waehle(s: State, today: string, id: KursId): State {
  const k = s.kurs; if (k?.id === id) return { ...s, kurs: { ...k, selbst: true } };
  const n = setzeKurs(s, today, id, lage(s, today), { selbst: true, warum: 'selbst' }); return { ...n, kurs: { ...n.kurs!, neu: undefined } }; // das Blatt zeigt gleich alles, eine Karte braucht es nicht
}
/** Die App entscheidet wieder. Wer sich nur umgesehen hat, bekommt den alten Kurs mit seinem Verlauf zurück. */
export function entscheide(s: State, today: string, funde: readonly Fund[] = []): State {
  const k = s.kurs; if (!k) return s;
  const l = lage(s, today), e = engpass(s, l), z = k.log[k.log.length - 1]; if (e === k.id) return { ...s, kurs: { ...k, selbst: undefined } };
  if (z && z.id === e && z.bis === today && z.warum === 'selbst') return { ...s, kurs: { id: z.id, hebel: z.hebel, seit: z.von, ab: z.von, vorher: z.vorher, log: k.log.slice(0, -1) } };
  const n = setzeKurs(s, today, e, l, { warum: 'selbst', funde }); return { ...n, kurs: { ...n.kurs!, neu: undefined } };
}

/** Wie viele Tage der Hebel gilt und an wie vielen davon etwas gemacht wurde. Auch ein Tag, an dem der Schritt nie zu sehen war, zählt: Dann kommt dieser Hebel eben nicht an. */
export function dabei(s: State, today: string): { tage: number; mit: number } {
  const k = s.kurs; if (!k) return { tage: 0, mit: 0 };
  const da = hebelVon(k).fordert.filter((a) => a !== 'auf'); let tage = 0, mit = 0;
  for (let d = k.ab; d < today; d = addDays(d, 1)) if (!freierTag(s, d)) { tage++; if (da.some((a) => (s.spur[d]?.s?.[a]?.n ?? -1) >= 0)) mit++; }
  return { tage, mit };
}
/** Eine Mitteilung, auf die nichts kam, zählt wie ein liegen gebliebener Schritt. Sonst käme jeden Tag dieselbe. */
export function ungesehen(s: State, today: string): State {
  const k = s.kurs; if (!k) return s;
  let n = s;
  if (k.id === 'wieder') { for (let d = k.ab; d < today; d = addDays(d, 1)) if (!n.spur[d]?.s?.waage && !freierTag(n, d) && !n.weights.some((w) => dayKey(w.t) === d) && !gang(n, 'waage', d).ruht) n = verpasst(n, d, 'waage'); return n; }
  if (!meldetLicht(s)) return s;
  for (let d = k.ab; d < today; d = addDays(d, 1)) if (!n.spur[d]?.s?.licht && !n.marks[d]?.out && !freierTag(n, d) && !freieNacht(n, addDays(d, -1)) && !gang(n, 'licht', d).ruht) n = verpasst(n, d, 'licht');
  return n;
}
/** Ob "Licht" gerade auch als Mitteilung kommt. Ohne Aufstehziel gibt es keinen Zeitpunkt dafür. */
export const meldetLicht = (s: State) => s.modules.schlaf && s.reminders.schritte && !!s.kurs && s.kurs.id !== 'laeuft' && s.kurs.id !== 'wieder' && s.kurs.id !== 'schlaf' && fragt(s, 'licht');

/** Nach so vielen Tagen wird verglichen: beim ersten Versuch sieben, bei jedem weiteren mit demselben Hebel eine Woche länger, höchstens drei. */
export const frist = (k: Kurs) => 7 * (1 + Math.min(2, k.log.filter((x) => x.id === k.id && x.hebel === k.hebel && x.von >= k.seit).length));
/** Der Morgen zieht den Abend nach, aber langsam: In der Studie dauerte es drei Wochen. Nach einer Woche steckt der Unterschied meist noch im Rauschen, und ein guter Hebel flöge zu früh raus. */
export const GEDULD = 21;
/** Um wie viele Minuten das Aufstehen früher liegt als in den Nächten vor dem Hebel. */
export function vorgerueckt(s: State, today: string): number {
  const k = s.kurs; if (!k) return 0;
  const wach = (bis: string, n: number) => nights(s.sleep, bis, n).filter((q): q is Night => !!q && !freieNacht(s, addDays(q.day, -1))).map((q) => q.wake).slice(-7), vor = wach(k.ab, 12), nach = wach(today, Math.min(14, daysBetween(k.ab, today)));
  return vor.length >= 3 && nach.length >= 4 ? Math.round(median(vor) - median(nach)) : 0;
}
/** Rückt das Aufstehen vor, ist der Hebel richtig, auch wenn das Einschlafen noch nicht folgt. */
export function geduld(s: State, today: string): boolean {
  const k = s.kurs; if (!k || k.id !== 'rhythmus' || hebelVon(k).id !== 'morgen' || daysBetween(k.ab, today) >= GEDULD) return false;
  const { tage, mit } = dabei(s, today); return vorgerueckt(s, today) >= (tage > 0 && mit / tage >= 0.35 ? 15 : 30);
}
/** Einmal am Tag oder wenn neue Messwerte da sind: Stimmt der Kurs noch? Ändert nichts, wenn alles bleibt. */
export function pruefe(alt0: State, today: string, funde: readonly Fund[] = []): State {
  if (!alt0.ready) return alt0;
  const s = ungesehen(alt0, today);
  const l = lage(s, today), e = engpass(s, l), k = s.kurs;
  if (!k) return setzeKurs(s, today, e, l, { funde });
  const alt = daysBetween(k.seit, today), ab = daysBetween(k.ab, today), fertig = geschafft(s, k.id, l), leer = stumm(s, k.id, l), los = fertig || leer;
  // Zurück aus der Pause geht es dort weiter, wo es aufgehört hat, falls das noch der Engpass ist.
  if (k.id === 'wieder' && fertig && alt >= 1 && k.davor && (k.davor.id === e || k.davor.selbst || !geschafft(s, k.davor.id, l))) return { ...s, kurs: { ...k.davor, log: k.log } };
  if (!k.selbst || alt >= 14) {
    const dringend = RANG.indexOf(e) < RANG.indexOf(k.id) && (e === 'wieder' || e === 'schlaf' || alt >= 4);
    // Ein erledigter Kurs geht, sobald etwas anderes dran ist. "Kurs halten" bleibt mindestens zwei Tage.
    if (e !== k.id && ((los && (k.id !== 'laeuft' || alt >= 2) && alt >= 1) || dringend)) return setzeKurs(s, today, e, l, { warum: k.id === 'laeuft' || !los ? 'dringender' : leer ? 'stumm' : 'geschafft', funde });
  }
  const K = KURSE[k.id], { tage, mit } = dabei(s, today), mitgemacht = tage > 0 && mit / tage >= 0.35;
  if (!K.mess || ab < frist(k) || tage < 5) return s;
  const w = urteil(s, today, l);
  if (w.u === 'besser') return mitgemacht ? { ...s, kurs: { ...k, ab: today, vorher: w.nachher, neu: true, log: [...k.log, eintrag(k, today, l, 'wirkt', w)].slice(-40) } } : s;
  if ((mitgemacht && w.u === 'unklar') || geduld(s, today)) return s;
  const i = K.hebel.findIndex((h) => h.id === k.hebel), neu = K.hebel[(i + 1) % K.hebel.length]!;
  return neu.id === k.hebel ? s : setzeKurs(s, today, k.id, l, { hebel: neu.id, warum: mitgemacht ? 'half-nicht' : 'kam-nicht-an', selbst: !!k.selbst, urteil: w });
}

/** Das Ziel am Morgen und am Abend: zweimal geschafft, eine Viertelstunde früher. Dreimal verfehlt, zurück dorthin, wo man ist. Den Morgen rückt advanceWake() vor. */
export function schirmLeiter(s: State, today: string): Plan {
  let p = s.plan; const w = p.wake, S = p.schirm;
  const zurueck: number[] = [];
  for (let i = 1; i < 15; i++) { const d = addDays(today, -i); if (d < w.since) break; const up = s.marks[d]?.up; if (!up || freieNacht(s, addDays(d, -1)) || freierTag(s, d)) continue; const t = (minOfDay(up) + DAY_START_MIN + 360) % 1440; if (t > s18(w.now) + 20) zurueck.push(t); else break; }
  if (s.kurs && zurueck.length >= 3) { const now = zeit(ab15(median(zurueck.slice(0, 3)))); if (s18(now) > s18(w.now)) p = { ...p, wake: { ...w, now, from: s18(now) > s18(w.from ?? w.now) ? now : w.from ?? w.now, since: today } }; }
  if (!S) return p;
  const aus = s18(p.screensOff), bett = new Map(nights(s.sleep, today, 15).filter((n): n is Night => !!n).map((n) => [addDays(n.day, -1), n.bed])); let gut = 0; const spaet: number[] = [];
  for (let i = 1; i < 15; i++) {
    const d = addDays(today, -i); if (d < S.seit) break; if (freieNacht(s, d)) continue;
    const off = s.marks[d]?.off, b = bett.get(d); if (!off && b == null) continue;
    const ok = (off != null && (minOfDay(off) + DAY_START_MIN + 360) % 1440 <= aus + 20) || (b != null && b <= aus + 60);
    if (ok) { if (spaet.length) break; gut++; } else { if (gut) break; if (b != null) spaet.push(b); }
  }
  if (gut >= 2 && aus > s18(S.ziel)) { const n = Math.max(s18(S.ziel), aus - 15); return { ...p, screensOff: zeit(n), schirm: n === s18(S.ziel) ? undefined : { ...S, seit: today } }; }
  if (spaet.length >= 3) { const n = ab15(median(spaet.slice(0, 3)) - 45); if (n > aus) return { ...p, screensOff: zeit(n), schirm: { ...S, seit: today } }; }
  return p;
}

// --- Was gefragt wird ------------------------------------------------------
/** Ob die App diese Sache gerade von sich aus fordert. Ohne Kurs gilt der ganze Tagesplan. */
export function fragt(s: State, a: Art): boolean {
  const k = s.kurs; if (!k) return a !== 'gehen' && a !== 'foto' && a !== 'kueche' && a !== 'schirm';
  return a === 'waage' || hebelVon(k).fordert.includes(a) || (k.id === 'laeuft' && a === 'schirm');
}
export const fragtEssen = (s: State) => !s.kurs || s.modules.essen === 'kcal' || KURSE[s.kurs.id].essen;

/** Wenn sonst nichts offen ist: eine kleine Sache, die gerade zu kurz kommt. Freiwillig, höchstens eine am Tag. */
export function einladung(s: State, now: Date, hell: boolean): Art | null {
  const day = dayKey(now), k = s.kurs; if (!k || k.id === 'wieder' || freierTag(s, day)) return null;
  const heute = s.spur[day]?.s ?? {}, schon = (['gehen', 'foto'] as const).filter((a) => heute[a] && !fragt(s, a));
  if (schon.length) { const p = heute[schon[0]!]!; return (p.n < 0 || minOfDay(now) - (p.t ?? 0) <= 120) && angebot(s, day, schon[0]!) ? schon[0]! : null; } // "noch mehr" nur, solange man dabei ist
  const t = now.getTime(), l = lage(s, day), frei: Art[] = [];
  if (hell && now.getHours() >= 13 && !fragt(s, 'gehen') && l.schritte != null && l.sonst != null && l.schritte < 0.8 * l.sonst) frei.push('gehen');
  if (s.modules.essen === 'zeit' && !fragt(s, 'foto') && !s.meals.some((m) => m.photo && t - Date.parse(m.t) < 3 * 1440 * MIN)) { const m = minOfDay(now), a = hm(s.plan.eatFrom) - DAY_START_MIN, b = hm(s.plan.eatTo) - DAY_START_MIN; if (m >= a - 30 && m < b) frei.push('foto'); }
  const zuletzt = (a: Art) => Object.keys(s.spur).filter((d) => d < day && s.spur[d]?.s?.[a]).sort().at(-1) ?? '';
  return frei.filter((a) => angebot(s, day, a)).sort((a, b) => zuletzt(a).localeCompare(zuletzt(b)))[0] ?? null;
}

// --- Worte ----------------------------------------------------------------
const rund5 = (m: number) => zeit(Math.round(m / 5) * 5);
/** Was die App sieht, in einem oder zwei Sätzen mit den eigenen Zahlen. */
export function grund(id: KursId, l: Lage): string {
  const n = l.naechte.length;
  switch (id) {
    case 'wieder': return `${l.luecke >= 3 ? `${l.luecke} Tage ohne Eintrag.` : 'Eine Weile war nichts eingetragen.'} Das zählt nicht gegen dich.`;
    case 'schlaf': return n ? `${n === 1 ? 'Letzte Nacht waren es' : `In den letzten ${n} Nächten waren es meist`} nur ${fmtDur(l.dauer!)}. Das ist zu wenig. Wer länger schläft, isst von selbst weniger.` : 'Mehr Schlaf macht alles andere leichter.';
    case 'rhythmus': return !n ? 'Früher einschlafen macht die Nächte länger.' : l.knapp && l.dauer! >= 400 ? `Du schläfst erst gegen ${rund5(l.bett!)} ein. Kannst du liegen bleiben, reicht es. Sonst nicht: ${l.knapp[0]} der letzten ${l.knapp[1]} Nächte waren kürzer als 5 h 30.` : l.dauer! >= 400 ? `Du schläfst lang genug, meist ${fmtDur(l.dauer!)}. Aber erst ab etwa ${rund5(l.bett!)}.` : `Du schläfst erst gegen ${rund5(l.bett!)} ein und kommst so nur auf ${fmtDur(l.dauer!)}.`;
    case 'kueche': return l.spaet ? `An ${l.spaet} von 7 Tagen hast du nach 22 Uhr gegessen.` : 'Abends geht am meisten daneben.';
    case 'gehen': return l.schritte != null && l.sonst != null ? `Zuletzt ${int(l.schritte)} Schritte am Tag, davor waren es ${int(l.sonst)}.` : 'Mehr Schritte, kleiner Anfang.';
    case 'steht': return l.tempo != null ? `Dein Trend bewegt sich seit vier Wochen kaum: ${l.tempo > 0 ? '+' : '−'}${kg(Math.abs(l.tempo))} kg pro Woche.` : 'Das Gewicht soll sich bewegen.';
    case 'laeuft': return n >= 3 || l.tempo != null ? 'In deinen Zahlen klemmt gerade nichts.' : 'Für mehr fehlen noch ein paar Tage mit Zahlen.';
  }
}
/** Was die App jetzt fordert. */
export function ansage(s: State): string {
  const k = s.kurs, p = s.plan; if (!k) return '';
  switch (`${k.id}.${hebelVon(k).id}`) {
    case 'wieder.eins': return 'Nur eine Sache: auf die Waage, 30 Sekunden. Der Rest wartet.';
    case 'schlaf.abend': return `Es zählt nur der Abend: Bildschirm aus bis ${p.screensOff}. Morgens gibt es kein Ziel.`;
    case 'schlaf.morgen': return 'Jetzt der Morgen: Licht, sobald du stehst. Das macht abends früher müde.';
    case 'rhythmus.morgen': return `Es zählt nur der Morgen: auf bis ${p.wake.now}, dann Rollo hoch. Der Morgen zieht den Abend nach.`;
    case 'rhythmus.abend': return `Jetzt der Abend: Bildschirm aus bis ${p.screensOff}. Zweimal geschafft, dann eine Viertelstunde früher.`;
    case 'rhythmus.essen': return `Jetzt das Essen: Küche zu bis ${p.eatTo}, gleich danach Zähne putzen.`;
    case 'kueche.zaehne': case 'steht.zaehne': return 'Nach dem letzten Bissen Zähne putzen. Mehr nicht.';
    case 'kueche.teller': case 'steht.teller': return 'Eine Woche lang jeden Teller fotografieren. Danach sieht man, woran es liegt.';
    case 'gehen.tuer': case 'steht.tuer': return 'Einmal am Tag Schuhe an. Den Rest entscheidest du an der Tür.';
    case 'gehen.licht': return 'Jetzt der Vormittag: erst Licht, dann Schuhe an.';
    default: return 'Nichts ändern. Wiegen, Licht, weiter so.';
  }
}
const vergleich = (m: Mess | null, v: number | null, n: number | null): string => {
  if (!m || v == null || n == null) return ''; const kilo = (x: number) => `${x > 0 ? '+' : '−'}${kg(Math.abs(x))}`;
  return m === 'bett' ? `Eingeschlafen meist um ${zeit(n)}, vorher um ${zeit(v)}. ` : m === 'dauer' ? `Meist ${fmtDur(n)} Schlaf, vorher ${fmtDur(v)}. ` : m === 'spaet' ? `Spät gegessen an ${n} von 7 Tagen, vorher an ${v}. ` : m === 'schritte' ? `${int(n)} Schritte am Tag, vorher ${int(v)}. ` : `${kilo(n)} kg pro Woche, vorher ${kilo(v)}. `;
};
/** Die Karte beim Wechsel: was der Vergleich ergeben hat und was jetzt kommt. */
export function karte(s: State, today: string): { kopf: string; text: string } {
  const k = s.kurs!, z = k.log[k.log.length - 1], name = KURSE[k.id].name, dann = ansage(s);
  if (z && z.id === k.id && z.bis === k.ab) {
    const h = hebelVon(z).name, m = KURSE[z.id].mess;
    if (z.warum === 'wirkt') return { kopf: `Es bewegt sich: ${name}`, text: `${vergleich(m, z.vorher, z.nachher)}Weiter so.` };
    if (z.warum === 'half-nicht') return { kopf: `${name}, anderer Hebel`, text: `Gemacht, aber ohne Wirkung: ${h}.\n\n${dann}` };
    if (z.warum === 'kam-nicht-an') return { kopf: `${name}, anderer Hebel`, text: `Nicht angekommen: ${h}.\n\n${dann}` };
  }
  if (z && z.warum === 'geschafft' && z.bis === k.seit && z.id !== 'wieder') {
    let i = k.log.length - 1; while (i > 0 && k.log[i - 1]!.id === z.id) i--; // gemessen am Anfang des Kurses, nicht am letzten Hebel
    return { kopf: `Geschafft: ${KURSE[z.id].name}`, text: `${vergleich(KURSE[z.id].mess, k.log[i]!.vorher, z.nachher).trim()}\n\n${k.id === 'laeuft' ? '' : `Als Nächstes: ${name}. ${grund(k.id, lage(s, today))} `}${dann}`.trim() };
  }
  return { kopf: `${k.log.length ? 'Neuer Kurs' : 'Dein Kurs'}: ${name}`, text: `${grund(k.id, lage(s, today))}\n\n${dann}` };
}
/** Welche Frage der Muster-Suche zu welchem Hebel gehört und wie die Antwort heißt. */
const EIGEN: Record<string, readonly [string, string]> = {
  'rhythmus.morgen': ['wake-bed-1', 'Eine Stunde früher auf heißt am selben Abend'],
  'rhythmus.essen': ['last-bed-1', 'Eine Stunde früher zuletzt gegessen heißt am selben Abend'],
};
/** Was die eigenen Daten zu diesem Hebel sagen, sobald es sicher und groß genug ist. */
export function eigen(k: Pick<Kurs, 'id' | 'hebel'>, funde: readonly Fund[]): string | null {
  const e = EIGEN[`${k.id}.${k.hebel}`], f = e && funde.find((x) => x.id === e[0]);
  return e && f && f.status === 'klar' && f.r > 0 && (f.je ?? 0) >= 5 ? `Bei dir gemessen: ${e[1]} ${fmtDur(f.je!)} früher eingeschlafen (${f.n} Tage).` : null;
}
/** Der Messwert zum Kurs, so frisch wie möglich. Früher und länger als sonst wird benannt, der Rest nicht. */
export function stand(s: State, today: string, l: Lage = lage(s, today)): string {
  const k = s.kurs; if (!k) return '';
  const heute = nights(s.sleep, today, 1)[0], vor = nights(s.sleep, addDays(today, -1), 7).filter((n): n is Night => !!n);
  switch (KURSE[k.id].mess) {
    case 'bett': { if (!heute) return l.bett != null ? `zuletzt gegen ${rund5(l.bett)}` : ''; const d = vor.length >= 3 ? median(vor.map((n) => n.bed)) - heute.bed : 0; return `eingeschlafen ${zeit(heute.bed)}${d >= 15 ? `, ${fmtDur(d)} früher als sonst` : ''}`; }
    case 'dauer': { if (!heute) return l.dauer != null ? `zuletzt ${fmtDur(l.dauer)}` : ''; const d = vor.length >= 3 ? heute.min - median(vor.map((n) => n.min)) : 0; return `${fmtDur(heute.min)} geschlafen${d >= 15 ? `, ${fmtDur(d)} mehr als sonst` : ''}`; }
    case 'spaet': return l.spaet ? `an ${l.spaet} von 7 Tagen spät gegessen` : 'eine Woche nichts nach 22 Uhr';
    case 'schritte': { const g = s.steps[addDays(today, -1)]; return g ? `gestern ${int(g)} Schritte` : ''; }
    case 'tempo': return l.tempo != null ? `${l.tempo > 0 ? '+' : '−'}${kg(Math.abs(l.tempo))} kg pro Woche` : '';
    default: return '';
  }
}
export const wertText = (m: Mess | null, v: number | null) => (v == null || !m ? '–' : m === 'bett' ? zeit(v) : m === 'dauer' ? fmtDur(v) : m === 'spaet' ? `${v} von 7` : m === 'schritte' ? int(v) : `${v > 0 ? '+' : '−'}${kg(Math.abs(v))} kg`);
export const AUSGANG: Record<Ausgang, string> = { geschafft: 'geschafft', wirkt: 'hat sich bewegt', 'half-nicht': 'gemacht, nichts bewegt', 'kam-nicht-an': 'kam nicht an', dringender: 'etwas war dringender', stumm: 'keine Zahlen mehr', selbst: 'selbst gewechselt' };
/** Wann die App das nächste Mal vergleicht und was dann passiert. */
export function ausblick(s: State, today: string): string {
  const k = s.kurs; if (!k || !KURSE[k.id].mess) return '';
  const ab = daysBetween(k.ab, today), bis = Math.max(0, frist(k) - ab), in_ = (n: number) => `In ${n} ${n === 1 ? 'Tag' : 'Tagen'}`;
  if (k.id === 'rhythmus' && hebelVon(k).id === 'morgen' && frist(k) < GEDULD) {
    if (bis > 0) return `${in_(bis)} schaut die App, ob das Aufstehen vorrückt. Wenn ja, bleibt es dabei: Der Abend folgt langsamer, er hat drei Wochen. Wenn nein, kommt ein anderer Hebel.`;
    if (geduld(s, today)) return `Das Aufstehen liegt ${fmtDur(vorgerueckt(s, today))} früher als am Anfang, also bleibt es dabei. Der Abend folgt langsamer. ${in_(GEDULD - ab)} vergleicht die App auch ihn.`;
  }
  return `${bis > 0 ? `${in_(bis)} vergleicht die App.` : 'Die App vergleicht, sobald genug Tage da sind.'} Hat sich etwas bewegt, bleibt es so. Sonst kommt ein anderer Hebel.`;
}
/** Was gerade zählt, als kurze Liste. */
export const zaehlt = (s: State): { art: Art; name: string }[] => (s.kurs ? hebelVon(s.kurs).fordert.map((art) => ({ art, name: SCHRITTE[art].name })) : []);

export interface Beleg { titel: string; text: string; links: readonly (readonly [string, string])[] }
export const KURSBELEGE: readonly Beleg[] = [
  { titel: 'Der Morgen zieht den Abend nach', text: '22 Nachteulen in zwei Gruppen. Die eine stand drei Wochen lang zwei bis drei Stunden früher auf, ging morgens ans Tageslicht, hielt feste Zeiten und mied abends helles Licht. Sie schlief am Ende rund zwei Stunden früher ein, aber nicht kürzer.', links: [['Facer-Childs 2019', 'https://doi.org/10.1016/j.sleep.2019.05.001']] },
  { titel: 'Wer länger schläft, isst weniger', text: '80 Erwachsene mit weniger als sechseinhalb Stunden Schlaf. Wer gut eine Stunde länger schlief, nahm am Tag etwa 270 Kalorien weniger zu sich, obwohl es nur um den Schlaf ging.', links: [['Tasali 2022', 'https://doi.org/10.1001/jamainternmed.2021.8098']] },
  { titel: 'Wenn das passiert, dann mache ich das', text: 'Pläne in dieser Form halfen in 94 Tests deutlich dabei, Vorsätze umzusetzen. Darum steht bei jedem Schritt, wann er dran ist.', links: [['Gollwitzer und Sheeran 2006', 'https://doi.org/10.1016/S0065-2601(06)38002-1']] },
  { titel: 'Hinweise nutzen sich ab', text: 'Vorschläge vom Handy brachten anfangs 66 Prozent mehr Schritte in der halben Stunde danach, danach ließ die Wirkung nach. Darum wechselt die App, statt lauter zu werden.', links: [['Klasnja 2019', 'https://doi.org/10.1093/abm/kay067']] },
];
