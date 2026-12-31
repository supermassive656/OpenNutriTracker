import { describe, expect, it } from 'vitest';
import type { Art, Ausgang, KursId, KursLog, Probe, Sleep, State } from '../src/core/state';
import { SPUR_TAGE, defaults, hydrate } from '../src/core/state';
import { addDays, atDay, clock, dayKey } from '../src/core/time';
import { SCHRITTE, angebot, antwort, benutzt, bilanz, freieNacht, gang, gezeigt, groessen, siege } from '../src/core/schritt';
import { ansage, ausblick, AUSGANG, dabei, einladung, engpass, entscheide, fragt, fragtEssen, frist, geduld, geschafft, grund, karte, KURSBELEGE, KURSE, lage, pruefe, RANG, schirmLeiter, setzeKurs, stand, urteil, vorgerueckt, waehle } from '../src/core/kurs';
import { nextStep } from '../src/core/plan';
import { remindersFor } from '../src/core/remind';
import { summary } from '../src/core/bridge';

const T = '2026-06-15', iso = (day: string, t: string) => atDay(day, t).toISOString();
/** Nächte bis heute, die letzte zuletzt: [ein, auf] */
const naechte = (list: readonly (readonly [string, string])[], bis = T): Sleep[] => list.map(([b, w], i) => { const day = addDays(bis, i - list.length + 1), bed = atDay(addDays(day, -1), b), wake = atDay(day, w); return { bed: bed.toISOString(), wake: wake.toISOString(), min: Math.round((wake.getTime() - bed.getTime()) / 60_000), src: 'garmin' as const }; });
const base = (o: Partial<State> = {}): State => { const d = defaults(T); return hydrate({ ...d, ready: true, plan: { ...d.plan, eatFrom: '12:00', eatTo: '19:30', dinner: '18:30', screensOff: '00:15', wake: { now: '10:30', goal: '07:30', step: 30, need: 3, since: '2026-06-01', from: '10:30' } }, ...o }, T); };
const tag = (n: number, a: Art, p: Partial<Probe>) => [addDays(T, -n), { s: { [a]: { z: 300, g: 0, n: -1, ...p } } }] as const;
const spur = (...x: (readonly [string, { s: Partial<Record<Art, Probe>> }])[]) => { const o: State['spur'] = {}; for (const [d, v] of x) o[d] = { ...o[d], s: { ...o[d]?.s, ...v.s } }; return o; };
const spaet = naechte([['03:20', '11:10'], ['03:40', '11:20'], ['02:50', '11:00'], ['04:00', '11:40'], ['03:30', '11:25']]), kurz = naechte([['03:10', '07:20'], ['02:40', '07:30'], ['03:30', '07:50'], ['01:30', '07:40'], ['03:00', '07:30']]), gut = naechte([['23:40', '07:40'], ['23:50', '07:30'], ['00:10', '07:50'], ['23:30', '07:20'], ['23:55', '07:45']]);

describe('Kleine Schritte', () => {
  const g = (s: State['spur'], a: Art = 'licht', marks: State['marks'] = {}) => gang({ spur: s, marks }, a, T);
  it('fangen mit der kleinsten Größe an und wachsen erst, wenn sie dreimal klappen', () => {
    expect(g({})).toEqual({ g: 0, form: 0 });
    expect(g(spur(tag(2, 'licht', { n: 0 }), tag(1, 'licht', { n: 0 }))).g).toBe(0);
    expect(g(spur(tag(3, 'licht', { n: 0 }), tag(2, 'licht', { n: 0 }), tag(1, 'licht', { n: 0 }))).g).toBe(1);
    expect(g(spur(tag(2, 'licht', { n: 1 }), tag(1, 'licht', { n: 1 }))).g).toBe(1);           // von selbst mehr gemacht
    expect(g(spur(...Array.from({ length: 40 }, (_, i) => tag(40 - i, 'licht', { n: 3, g: 3 })))).g).toBe(groessen('licht') - 1);
  });
  it('wachsen mit jeder Größe langsamer', () => {
    const nach = (n: number) => g(spur(...Array.from({ length: n }, (_, i) => tag(n - i, 'licht', { n: i < 3 ? 0 : i < 8 ? 1 : 2, g: i < 3 ? 0 : i < 8 ? 1 : 2 })))).g; expect([2, 3, 7, 8, 14, 15].map(nach)).toEqual([0, 1, 1, 2, 2, 3]);
  });
  it('werden kleiner, wenn sie liegen bleiben, und machen dann Pause statt lauter zu werden', () => {
    const drei = [tag(9, 'licht', { n: 0 }), tag(8, 'licht', { n: 0 }), tag(7, 'licht', { n: 0 })];
    expect(g(spur(...drei, tag(6, 'licht', { g: 1 }))).g).toBe(1);
    expect(g(spur(...drei, tag(6, 'licht', { g: 1 }), tag(5, 'licht', { g: 1, r: 'nein' }))).g).toBe(0);
    const weg = g(spur(...drei, ...[6, 5].map((n) => tag(n, 'licht', { g: 1 })), ...[4, 3, 2].map((n) => tag(n, 'licht', {})))); expect(weg).toEqual({ g: 0, form: 1, ruht: addDays(T, 4) });
    const s = base({ spur: spur(...[4, 3, 2].map((n) => tag(n, 'licht', {}))) }); expect(angebot(s, T, 'licht')).toBeNull(); expect(angebot(s, addDays(T, 4), 'licht')).toMatchObject({ g: 0, titel: 'Ans Fenster stellen.' });
  });
  it('zählen Tage nicht, an denen sie nicht zu sehen waren oder die frei sind', () => {
    const s = spur(tag(20, 'licht', { n: 0 }), tag(11, 'licht', { n: 0 }), tag(1, 'licht', { n: 0 })); expect(g(s).g).toBe(1);
    const zwei = spur(tag(3, 'licht', { n: 0 }), tag(2, 'licht', {}), tag(1, 'licht', {})), frei = { [addDays(T, -2)]: { frei: true }, [addDays(T, -1)]: { frei: true } };
    expect(gang({ spur: { ...zwei }, marks: frei }, 'licht', T)).toEqual({ g: 0, form: 0 });
  });
  it('nehmen „Kleiner“ als neue Größe', () => {
    const s = base({ spur: spur(...[5, 4, 3].map((n) => tag(n, 'licht', { n: 0 }))) }), now = atDay(T, '10:40'); expect(angebot(s, T, 'licht')).toMatchObject({ g: 1, kleiner: true });
    const k = antwort(gezeigt(s, now, 'licht'), now, 'licht', 'kleiner', 1); expect(angebot(k, T, 'licht')).toMatchObject({ g: 0, titel: 'Rollo hoch.', kleiner: false });
    const j = antwort(k, now, 'licht', 'ja', 0); expect(j.spur[T]!.s!.licht).toMatchObject({ g: 1, n: 0, r: 'ja' }); expect(gang(j, 'licht', addDays(T, 1)).g).toBe(0);
  });
  it('bieten nach „Gemacht“ genau eine Größe mehr an, und „Reicht“ gilt', () => {
    const now = atDay(T, '10:40'); let s = antwort(base(), now, 'licht', 'ja', 0); expect(angebot(s, T, 'licht')).toMatchObject({ g: 1, mehr: true });
    expect(angebot(antwort(s, now, 'licht', 'reicht'), T, 'licht')).toBeNull(); expect(gang(antwort(s, now, 'licht', 'reicht'), 'licht', addDays(T, 1)).g).toBe(0);
    s = antwort(s, now, 'licht', 'ja', 1); expect(angebot(s, T, 'licht')).toBeNull(); expect(angebot(antwort(base(), now, 'waage', 'ja'), T, 'waage')).toBeNull(); expect(angebot(antwort(base(), now, 'licht', 'nein'), T, 'licht')).toBeNull();
  });
  it('bleiben kurz: eine Bewegung im Titel, ein Satz darunter', () => {
    for (const [a, x] of Object.entries(SCHRITTE)) for (const q of [...x.formen, ...x.mehr]) { expect(q.titel.length, a).toBeLessThanOrEqual(36); expect(q.text.length, a).toBeLessThanOrEqual(72); expect(q.titel, a).toMatch(/\.$/); }
  });
  it('zeigen als Sieg nur, was wirklich passiert ist', () => {
    const now = atDay(T, '12:30'), s = antwort(base({ marks: { [T]: { up: iso(T, '11:10') } }, weights: [{ t: iso(T, '11:20'), kg: 90, src: 'waage' }] }), now, 'licht', 'ja', 0);
    expect(siege(s, now)).toEqual(['auf 11:10', 'Licht', 'gewogen']); expect(siege(base(), now)).toEqual([]); expect(siege(gezeigt(base(), now, 'licht'), now)).toEqual([]);
  });
  it('fassen zusammen, was klappt und wann', () => {
    const b = bilanz(base({ spur: spur(...[1, 2, 3, 4].map((n) => tag(n, 'licht', { n: 0, t: 375 + n })), ...[1, 2, 3, 4].map((n) => tag(n, 'schirm', n === 1 ? { n: 0, t: 1290 } : {}))) }), T);
    expect(b[0]).toEqual({ art: 'licht', an: 4, ja: 4, um: '11:20', ruht: false }); expect(b[1]).toMatchObject({ art: 'schirm', an: 4, ja: 1 });
  });
});

describe('Nutzung', () => {
  it('wird nur mitgeschrieben, wenn es eingeschaltet ist, und nicht endlos', () => {
    const now = atDay(T, '11:00'), an = benutzt(base(), now); expect(an.spur[T]).toEqual({ auf: [360] }); expect(benutzt(an, atDay(T, '11:01'))).toBe(an); expect(benutzt(an, now, 'schlaf').spur[T]!.wo).toEqual({ schlaf: 1 });
    const aus = base({ nutzung: false }); expect(benutzt(aus, now)).toBe(aus); expect(benutzt(aus, now, 'schlaf')).toBe(aus);
    const lang = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [addDays(T, -i), { auf: [1] }])); expect(Object.keys(hydrate({ ...base(), spur: lang }, T).spur)).toHaveLength(SPUR_TAGE); expect(hydrate({ ...base(), spur: lang }, T).spur[T]).toBeDefined();
  });
  it('kommt mit alten und kaputten Ständen zurecht', () => {
    const { spur: _s, nutzung: _n, ...alt } = base(); expect(hydrate(alt, T)).toMatchObject({ spur: {}, nutzung: true, reminders: { schritte: true } });
    const x = hydrate({ ...base(), kurs: { id: 'schlaf' }, spur: { quatsch: 1 } }, T); expect(x.kurs).toBeUndefined(); expect(x.spur).toEqual({});
  });
});

describe('Kurs', () => {
  const K = (s: State, day = T) => pruefe(s, day).kurs!;
  it('findet den dringendsten Engpass aus den eigenen Zahlen', () => {
    expect(K(base({ sleep: kurz }))).toMatchObject({ id: 'schlaf', hebel: 'abend', vorher: 270, neu: true }); expect(K(base({ sleep: spaet }))).toMatchObject({ id: 'rhythmus', hebel: 'morgen' }); expect(K(base({ sleep: gut })).id).toBe('laeuft'); expect(K(base()).id).toBe('laeuft');
    const steps = Object.fromEntries(Array.from({ length: 34 }, (_, i) => [addDays(T, -i - 1), i < 5 ? 4200 : 8600])); expect(K(base({ sleep: gut, steps })).id).toBe('gehen'); expect(K(base({ sleep: spaet, steps })).id).toBe('rhythmus');
    const fasts = [3, 2, 1].map((n) => ({ start: iso(addDays(T, -n - 1), '19:00'), end: iso(addDays(T, -n), '01:20'), goal: 16 })); expect(K(base({ sleep: gut, fasts })).id).toBe('kueche');
    expect(K(base({ sleep: spaet, weights: [{ t: iso(addDays(T, -4), '10:00'), kg: 90, src: 'waage' }] })).id).toBe('wieder');
    const weights = Array.from({ length: 14 }, (_, i) => ({ t: iso(addDays(T, -26 + i * 2), '10:00'), kg: 90 + (i % 2) * 0.2, src: 'waage' as const })); expect(K(base({ sleep: gut, weights })).id).toBe('steht');
  });
  it('meldet ganz am Anfang nichts, wenn nichts klemmt', () => { expect(K(base()).neu).toBeUndefined(); expect(grund('laeuft', lage(base(), T))).toMatch(/fehlen noch/); expect(grund('laeuft', lage(base({ sleep: gut }), T))).toMatch(/klemmt gerade nichts/); });
  it('schaut nicht auf den Schlaf, wenn der Bereich aus ist', () => { expect(K(base({ sleep: kurz, modules: { waage: true, essen: 'zeit', schlaf: false, training: false } })).id).toBe('laeuft'); });
  it('wertet Silvester und freie Tage nicht', () => {
    const J = '2027-01-01', s = { ...base(), sleep: naechte([['23:40', '07:40'], ['23:50', '07:30'], ['00:10', '07:50'], ['23:30', '07:20'], ['05:50', '13:00']], J) }; expect(lage(s, J).naechte).toHaveLength(4); expect(engpass(s, lage(s, J))).toBe('laeuft');
    const frei = base({ sleep: spaet, marks: { [addDays(T, -1)]: { frei: true } } }); expect(lage(frei, T).naechte).toHaveLength(4);
  });
  it('holt Ziele dahin, wo man ist, und nie weiter als nötig', () => {
    const s = pruefe(base({ sleep: spaet }), T); expect(s.plan.wake).toMatchObject({ now: '11:15', goal: '07:30', step: 15, need: 2, since: T, from: '11:15' }); expect(s.plan).toMatchObject({ screensOff: '02:45', schirm: { ziel: '00:15', seit: T } });
    const nah = pruefe(base({ sleep: naechte([['02:10', '10:20'], ['02:00', '10:30'], ['02:20', '10:10'], ['02:15', '10:40'], ['01:50', '10:30']]) }), T); expect(nah.kurs!.id).toBe('rhythmus'); expect(nah.plan.wake.now).toBe('10:30'); expect(nah.plan.screensOff).toBe('01:15');
    expect(pruefe(base({ sleep: gut }), T).plan).toEqual(base().plan);
  });
  it('springt nicht: gleicher Tag, gleiche Zahlen, gleicher Kurs', () => {
    const a = pruefe(base({ sleep: spaet }), T); expect(pruefe(a, T)).toBe(a);
    const grenze = { ...a, sleep: naechte([['00:50', '08:40'], ['01:00', '08:40'], ['00:40', '08:40'], ['01:10', '08:40'], ['00:55', '08:40']], addDays(T, 5)) }; expect(engpass(grenze, lage(grenze, addDays(T, 5)))).toBe('laeuft'); expect(K(grenze, addDays(T, 5)).id).toBe('rhythmus'); // besser, aber noch nicht geschafft
    const fertig = { ...a, sleep: naechte([['00:10', '08:10'], ['00:20', '08:10'], ['23:50', '08:00'], ['00:10', '08:10'], ['00:05', '08:00']], addDays(T, 5)) }; expect(K(fertig, addDays(T, 5))).toMatchObject({ id: 'laeuft', log: [{ id: 'rhythmus', warum: 'geschafft' }] });
  });
  it('feiert nichts, wenn nur die Zahlen fehlen', () => {
    // Die Uhr bleibt liegen, die App wird weiter benutzt.
    const a = pruefe(base({ sleep: spaet }), T); let s = a; const tage = 12; for (let i = 1; i <= tage; i++) { const d = addDays(T, i); s = pruefe({ ...s, weights: [{ t: iso(d, '10:00'), kg: 90, src: 'waage' }] }, d); }
    expect(s.kurs!.id).toBe('laeuft'); expect(s.kurs!.log.at(-1)).toMatchObject({ id: 'rhythmus', warum: 'stumm' }); expect(karte(s, addDays(T, tage)).kopf).toBe('Neuer Kurs: Kurs halten'); expect(s.kurs!.log.some((x) => x.warum === 'geschafft' || x.warum === 'wirkt')).toBe(false);
  });
  it('lässt den Schlaf-Kurs los, wenn der Bereich ausgeschaltet wird', () => { const a = pruefe(base({ sleep: spaet }), T), b = { ...a, modules: { ...a.modules, schlaf: false }, sleep: naechte(spaet.map(() => ['03:20', '11:10'] as const), addDays(T, 1)) }; expect(K(b, addDays(T, 1))).toMatchObject({ id: 'laeuft', log: [{ id: 'rhythmus', warum: 'stumm' }] }); });
  it('wechselt bei zu wenig Schlaf sofort', () => { const a = pruefe(base({ sleep: spaet }), T), b = { ...a, sleep: [...spaet, ...naechte([['04:00', '07:00'], ['04:20', '07:10'], ['03:50', '07:00']], addDays(T, 3))] }; expect(K(b, addDays(T, 3))).toMatchObject({ id: 'schlaf', log: [{ id: 'rhythmus', warum: 'dringender' }] }); });

  /** Ein paar Tage mit einem Hebel: Schlafzeiten und wie oft Licht gemacht wurde. Gewogen wird weiter, sonst wäre es eine Pause. */
  const zeitraum = (bett: string, gemacht: number, n = 7, auf = '11:20') => {
    const a = pruefe(base({ sleep: spaet }), T), bis = addDays(T, n), sp = { ...a.spur }; for (let i = 0; i < n; i++) sp[addDays(T, i)] = { s: { licht: { z: 370, g: 0, n: i < gemacht ? 0 : -1 } } };
    return { s: { ...a, spur: sp, weights: [{ t: iso(addDays(bis, -1), '11:00'), kg: 90, src: 'waage' as const }], sleep: [...spaet, ...naechte(Array.from({ length: n }, () => [bett, auf] as const), bis)] }, bis };
  };
  it('unterscheidet: nicht gemacht, gemacht ohne Wirkung, gemacht mit Wirkung', () => {
    const a = zeitraum('03:35', 1); expect(dabei(a.s, a.bis)).toEqual({ tage: 7, mit: 1 }); expect(K(a.s, a.bis)).toMatchObject({ id: 'rhythmus', hebel: 'abend', neu: true, log: [{ hebel: 'morgen', warum: 'kam-nicht-an' }] });
    const b = zeitraum('03:35', 6); expect(K(b.s, b.bis)).toMatchObject({ hebel: 'abend', log: [{ hebel: 'morgen', warum: 'half-nicht' }] });
    const c = zeitraum('02:40', 6), n = K(c.s, c.bis); expect(n).toMatchObject({ hebel: 'morgen', ab: c.bis, vorher: 520, log: [{ warum: 'wirkt', vorher: 570, nachher: 520 }] }); expect(n.seit).toBe(T); expect(n.neu).toBe(true);
    expect(K({ ...a.s, spur: {} }, a.bis)).toMatchObject({ hebel: 'abend', log: [{ warum: 'kam-nicht-an' }] }); // nie zu sehen gewesen: Dann ist es der falsche Hebel
  });
  it('wartet auf den Abend, solange der Morgen vorrückt, aber höchstens drei Wochen', () => {
    // Eine halbe Stunde früher auf, das Einschlafen folgt noch nicht: Der Hebel ist richtig.
    for (const n of [7, 14, 20]) { const x = zeitraum('03:35', n - 1, n, '10:50'); expect(vorgerueckt(x.s, x.bis)).toBe(30); expect(geduld(x.s, x.bis)).toBe(true); expect(pruefe(x.s, x.bis)).toBe(x.s); }
    const z = zeitraum('03:35', 20, 21, '10:50'); expect(geduld(z.s, z.bis)).toBe(false); expect(K(z.s, z.bis)).toMatchObject({ hebel: 'abend', log: [{ hebel: 'morgen', warum: 'half-nicht' }] });
    // Folgt der Abend, zählt das sofort. Rückt der Morgen nicht vor, wird wie sonst nach einer Woche gewechselt.
    const gut = zeitraum('02:40', 13, 14, '10:20'); expect(K(gut.s, gut.bis)).toMatchObject({ hebel: 'morgen', log: [{ warum: 'wirkt' }] }); const spaeter = zeitraum('03:35', 6, 7, '11:50'); expect(vorgerueckt(spaeter.s, spaeter.bis)).toBe(-30); expect(K(spaeter.s, spaeter.bis).hebel).toBe('abend');
    // Wer nichts antippt, aber deutlich früher auf ist, macht es trotzdem. Ein paar Minuten reichen dann nicht.
    const still = zeitraum('03:35', 0, 7, '10:45'), kaum = zeitraum('03:35', 0, 7, '11:00'); expect(K(still.s, still.bis)).toMatchObject({ hebel: 'morgen', log: [] }); expect(K(kaum.s, kaum.bis)).toMatchObject({ hebel: 'abend', log: [{ warum: 'kam-nicht-an' }] });
    // Nur beim Morgen
    const abend = { ...zeitraum('03:35', 6, 7, '10:45').s }; expect(geduld({ ...abend, kurs: { ...abend.kurs!, hebel: 'abend' } }, addDays(T, 7))).toBe(false); expect(geduld({ ...abend, kurs: undefined }, addDays(T, 7))).toBe(false);
  });
  it('sagt vorher, was wann verglichen wird', () => {
    const s = pruefe(base({ sleep: spaet }), T), x = zeitraum('03:35', 9, 10, '10:35');
    expect(ausblick(s, T)).toBe('In 7 Tagen schaut die App, ob das Aufstehen vorrückt. Wenn ja, bleibt es dabei: Der Abend folgt langsamer, er hat drei Wochen. Wenn nein, kommt ein anderer Hebel.'); expect(ausblick(s, addDays(T, 6))).toMatch(/^In 1 Tag schaut/);
    expect(ausblick(x.s, x.bis)).toBe('Das Aufstehen liegt 45 Min früher als am Anfang, also bleibt es dabei. Der Abend folgt langsamer. In 11 Tagen vergleicht die App auch ihn.');
    expect(ausblick({ ...s, kurs: { ...s.kurs!, hebel: 'abend' } }, addDays(T, 2))).toBe('In 5 Tagen vergleicht die App. Hat sich etwas bewegt, bleibt es so. Sonst kommt ein anderer Hebel.'); expect(ausblick(pruefe(base({ sleep: gut }), T), T)).toBe('');
    const unklar = zeitraum('03:15', 6, 8); expect(ausblick(unklar.s, unklar.bis)).toMatch(/^Die App vergleicht, sobald genug Tage da sind\./);
  });
  it('wechselt auch bei Mitteilungen, auf die nichts kommt', () => {
    // Die App geht nur abends auf: Morgens kommt jeden Tag eine Mitteilung, nie eine Antwort.
    let s = pruefe(base({ sleep: spaet }), T); const titel: string[] = [], hebel: string[] = [];
    for (let i = 0; i < 24; i++) {
      const d = addDays(T, i); titel.push(remindersFor(s, atDay(d, '05:10'), 1).find((r) => r.g != null)?.title ?? '–'); hebel.push(s.kurs!.hebel);
      s = { ...s, weights: [{ t: iso(d, '21:00'), kg: 90, src: 'waage' }], sleep: [...s.sleep, ...naechte([['03:30', '11:20']], addDays(d, 1))] }; s = pruefe(s, addDays(d, 1));
    }
    expect(titel.slice(0, 9)).toEqual(['Rollo hoch', 'Rollo hoch', 'Rollo hoch', '–', '–', '–', '–', '–', '–']); expect(hebel.slice(0, 8)).toEqual([...Array(7).fill('morgen'), 'abend']); expect(new Set(hebel).size).toBe(3);
    const wieder = titel.findIndex((t, i) => i > 8 && t !== '–'); expect(wieder).toBeGreaterThan(8); expect(titel[wieder]).toBe('Ans Fenster stellen'); expect(titel.filter((t) => t !== '–').length).toBeLessThanOrEqual(8);
  });
  it('gibt einem unklaren Ergebnis eine Woche mehr', () => { const a = zeitraum('03:15', 6), b = zeitraum('03:15', 12, 14); expect(K(a.s, a.bis)).toMatchObject({ hebel: 'morgen', log: [] }); expect(K(b.s, b.bis)).toMatchObject({ hebel: 'abend', log: [{ warum: 'half-nicht' }] }); });
  it('lässt jedem weiteren Anlauf mehr Zeit', () => {
    const k = (n: number) => ({ id: 'schlaf' as const, hebel: 'abend', seit: '2026-05-01', ab: T, vorher: null, log: Array.from({ length: n }, () => ({ id: 'schlaf' as const, hebel: 'abend', von: '2026-05-02', bis: T, vorher: null, nachher: null, warum: 'kam-nicht-an' as const })) });
    expect([0, 1, 2, 5].map((n) => frist(k(n)))).toEqual([7, 14, 21, 21]); expect(frist({ ...k(3), hebel: 'morgen' })).toBe(7); expect(frist({ ...k(3), seit: T })).toBe(7);
  });
  it('hält Rauschen nicht für Wirkung', () => {
    let z = 17, falsch = 0; const u = () => (z = (z * 16807) % 2147483647) / 2147483647, eine = () => { const m = 390 + Math.round((u() + u() + u() - 1.5) * 170); return [`0${Math.floor((m % 1440) / 60)}`.slice(-2) + ':' + `0${m % 60}`.slice(-2), '11:30'] as const; };
    for (let k = 0; k < 400; k++) { const vor = naechte(Array.from({ length: 7 }, eine).map(([b, w]) => [clock(atDay(T, '00:00').getTime() + ((+b.slice(0, 2) * 60 + +b.slice(3)) - 180) * 60_000), w] as const)), nach = naechte(Array.from({ length: 7 }, eine).map(([b, w]) => [clock(atDay(T, '00:00').getTime() + ((+b.slice(0, 2) * 60 + +b.slice(3)) - 180) * 60_000), w] as const), addDays(T, 7)); const s = { ...base({ sleep: [...vor, ...nach] }), kurs: { id: 'rhythmus' as const, hebel: 'morgen', seit: T, ab: T, vorher: 0, log: [] } }; if (urteil(s, addDays(T, 7), lage(s, addDays(T, 7))).u === 'besser') falsch++; }
    expect(falsch / 400).toBeLessThan(0.16);
  });
  it('nimmt den Hebel zuerst, auf den die eigenen Muster zeigen', () => { expect(pruefe(base({ sleep: spaet }), T, [{ id: 'last-bed-1', status: 'klar', r: 0.5 }]).kurs!.hebel).toBe('essen'); expect(pruefe(base({ sleep: spaet }), T, [{ id: 'last-bed-1', status: 'hinweis', r: 0.5 }]).kurs!.hebel).toBe('morgen'); });
  it('lässt eine eigene Wahl zwei Wochen stehen', () => { const s = setzeKurs(base({ sleep: spaet }), T, 'gehen', lage(base({ sleep: spaet }), T), { selbst: true }); const mit = (n: number) => K({ ...s, sleep: naechte(spaet.map(() => ['03:20', '11:10'] as const), addDays(T, n)) }, addDays(T, n)).id; expect(mit(6)).toBe('gehen'); expect(mit(14)).toBe('rhythmus'); });
  it('gibt nach einem Blick auf andere Kurse den alten samt Verlauf zurück', () => {
    const a = pruefe(base({ sleep: spaet }), T), bis = addDays(T, 3), b = { ...a, sleep: naechte(spaet.map(() => ['03:20', '11:10'] as const), bis), kurs: { ...a.kurs!, neu: undefined } }, w = waehle(b, bis, 'gehen');
    expect(w.kurs).toMatchObject({ id: 'gehen', selbst: true, seit: bis, log: [{ id: 'rhythmus', warum: 'selbst' }] }); expect(w.kurs!.neu).toBeUndefined();
    expect(entscheide(w, bis).kurs).toEqual({ id: 'rhythmus', hebel: 'morgen', seit: T, ab: T, vorher: a.kurs!.vorher, log: [] }); expect(waehle(b, bis, 'rhythmus').kurs).toMatchObject({ seit: T, selbst: true, log: [] });
    expect(entscheide(w, addDays(bis, 1)).kurs).toMatchObject({ id: 'rhythmus', seit: addDays(bis, 1), log: [{ id: 'rhythmus' }, { id: 'gehen' }] });
  });
  it('macht nach einer Pause dort weiter, wo es aufgehört hat', () => {
    const a = pruefe(base({ sleep: spaet, weights: [{ t: iso(T, '10:00'), kg: 90, src: 'waage' }] }), T), spaeter = (n: number) => ({ ...a, sleep: naechte(spaet.map(() => ['03:20', '11:10'] as const), addDays(T, n)) });
    const p = pruefe(spaeter(3), addDays(T, 3)); expect(p.kurs).toMatchObject({ id: 'wieder', davor: { id: 'rhythmus', hebel: 'morgen', ab: T }, log: [] });
    const z = pruefe({ ...p, weights: [...p.weights, { t: iso(addDays(T, 3), '12:00'), kg: 90, src: 'waage' as const }] }, addDays(T, 4)); expect(z.kurs).toMatchObject({ id: 'rhythmus', hebel: 'morgen', seit: T, ab: T, log: [] }); expect(z.kurs!.neu).toBeUndefined(); expect(z.kurs!.davor).toBeUndefined();
  });
  it('kommt nach der Pause mit einer Sache zurück und dann zum eigentlichen Kurs', () => {
    const s = pruefe(base({ sleep: spaet, weights: [{ t: iso(addDays(T, -5), '10:00'), kg: 90, src: 'waage' }] }), T); expect(s.kurs!.id).toBe('wieder');
    const t = (h: string, x: State = s) => nextStep(x, atDay(T, h)); expect(t('10:00')).toMatchObject({ id: 'waage', cta: 'Wiegen' }); expect(t('17:00').id).toBe('waage'); expect(t('19:45').id).toBe('waage');
    const w = { ...s, weights: [...s.weights, { t: iso(T, '17:05'), kg: 90, src: 'waage' as const }] }; expect(t('17:10', w)).toMatchObject({ id: 'frei', title: 'Das war alles.' }); expect(K(w, addDays(T, 1)).id).toBe('rhythmus');
  });
});

describe('Morgen- und Abendleiter', () => {
  const start = (o: Partial<State> = {}) => pruefe(base({ sleep: spaet, ...o }), T);
  it('rückt den Bildschirm-Schluss nach zwei geschafften Abenden eine Viertelstunde vor, bis zum eigenen Ziel', () => {
    const s = start(), off = (n: number, t: string) => [addDays(T, n), { off: iso(addDays(T, n), t) }] as const, bis = addDays(T, 2);
    expect(schirmLeiter({ ...s, marks: Object.fromEntries([off(0, '02:40'), off(1, '02:55')]) }, bis)).toMatchObject({ screensOff: '02:30', schirm: { ziel: '00:15', seit: bis } }); expect(schirmLeiter({ ...s, marks: Object.fromEntries([off(0, '02:40'), off(1, '03:40')]) }, bis)).toBe(s.plan);
    expect(schirmLeiter({ ...s, sleep: [...spaet, ...naechte([['03:20', '11:00'], ['03:30', '11:00']], bis)] }, bis).screensOff).toBe('02:30'); // die Uhr reicht als Beleg
    const fast = { ...s, plan: { ...s.plan, screensOff: '00:30' }, marks: Object.fromEntries([off(0, '00:20'), off(1, '00:30')]) }; expect(schirmLeiter(fast, bis)).toMatchObject({ screensOff: '00:15', schirm: undefined });
  });
  it('geht nach drei verfehlten Morgen zurück dorthin, wo man ist', () => {
    const s = start(), ups = Object.fromEntries([1, 2, 3].map((n) => [addDays(T, n), { up: iso(addDays(T, n), '12:10') }])); expect(schirmLeiter({ ...s, marks: ups }, addDays(T, 4)).wake).toMatchObject({ now: '12:00', from: '12:00', goal: '07:30', since: addDays(T, 4) });
    const { [addDays(T, 2)]: _x, ...zwei } = ups; expect(schirmLeiter({ ...s, marks: zwei }, addDays(T, 4)).wake).toBe(s.plan.wake); expect(schirmLeiter(base({ marks: ups }), addDays(T, 4)).wake.now).toBe('10:30'); // ohne Kurs bleibt der Plan unberührt
  });
});

describe('Der Kurs bestimmt den Tag', () => {
  const s = pruefe(base({ sleep: spaet, marks: { [T]: { up: iso(T, '11:10') } } }), T), at = (x: State, t: string, d = T) => nextStep(x, atDay(d, t));
  it('fragt bei „Früher schlafen“ nach Morgen und Licht, nicht nach dem Essen', () => {
    expect(at(s, '11:12')).toMatchObject({ id: 'licht', title: 'Rollo hoch.', cta: 'Gemacht', skip: true }); const l = antwort(s, atDay(T, '11:13'), 'licht', 'ja', 0); expect(at(l, '11:14')).toMatchObject({ id: 'waage' });
    const w = { ...l, weights: [{ t: iso(T, '11:15'), kg: 90, src: 'waage' as const }] }; expect(at(w, '11:16')).toMatchObject({ id: 'licht', alt: 'Reicht', sub: expect.stringMatching(/^Wenn du magst/) });
    const r = antwort(w, atDay(T, '11:17'), 'licht', 'reicht'); for (const t of ['12:30', '15:30', '18:20']) expect(['essen', 'snack', 'abend']).not.toContain(at(r, t).id);
    expect(fragt(s, 'licht')).toBe(true); expect(fragt(s, 'schirm')).toBe(false); expect(fragtEssen(s)).toBe(false); expect(fragtEssen({ ...s, modules: { ...s.modules, essen: 'kcal' } })).toBe(true);
  });
  it('fordert kein Licht, wenn es dunkel ist', () => { expect(at({ ...s, marks: { [T]: { up: iso(T, '04:55') } } }, '04:58').id).not.toBe('licht'); const w = pruefe(base({ sleep: naechte([...Array(5)].map(() => ['03:20', '11:10'] as const), '2026-12-15') }), '2026-12-15'); w.marks['2026-12-15'] = { up: iso('2026-12-15', '14:50') }; expect(at(w, '15:00', '2026-12-15').id).toBe('licht'); expect(at(w, '16:55', '2026-12-15').id).not.toBe('licht'); });
  it('nennt bei „Mehr schlafen“ morgens kein Ziel und abends die kleinste Bewegung', () => {
    const k = pruefe(base({ sleep: kurz }), T); expect(at(k, '10:00')).toMatchObject({ id: 'auf', title: 'Füße auf den Boden.', sub: 'Heute ohne Ziel.' });
    const n = at(k, clock(atDay(T, k.plan.screensOff).getTime() + 60_000)); expect(n).toMatchObject({ id: 'nacht', title: 'Handy ans Kabel, weg vom Bett.', sub: '30 Sekunden.', cta: 'Gemacht' });
    const ab = { ...s, kurs: { ...s.kurs!, hebel: 'abend' } }; expect(at(ab, '02:50').sub).toBe('30 Sekunden. Der Wecker auf 11:15 wird dabei gestellt.');
  });
  it('lässt Silvester und Neujahr in Ruhe', () => {
    const S = '2026-12-31', x = pruefe({ ...base({ sleep: [] }), sleep: naechte([['03:20', '11:10'], ['03:40', '11:20'], ['02:50', '11:00'], ['04:00', '11:40'], ['03:30', '11:25']], S) }, S); expect(x.kurs!.id).toBe('rhythmus');
    expect(at(x, '03:30', S)).toMatchObject({ id: 'nacht', title: 'Diese Nacht zählt nicht.' }); expect(at(x, '03:30', S).cta).toBeUndefined(); expect(at(x, '10:50', '2027-01-01')).toMatchObject({ id: 'auf', sub: 'Heute ohne Ziel.' });
    const m = remindersFor(x, atDay(S, '12:00'), 3); expect(m.filter((r) => dayKey(r.at) === S)).toEqual([]); expect(m.filter((r) => dayKey(r.at) === '2027-01-01').map((r) => r.title)).toEqual(['Jetzt fasten? Fertig um 12:00']);
  });
  it('wertet Silvester doch, wenn es ausdrücklich zählt', () => {
    const S = '2026-12-31', x = base({ marks: { [S]: { frei: false } } }); expect(freieNacht(x, S)).toBe(false); expect(freieNacht(base(), S)).toBe(true); expect(freieNacht(base(), '2026-12-30')).toBe(false);
    expect(remindersFor(x, atDay(S, '12:00'), 1).some((r) => r.title.startsWith('Jetzt fasten'))).toBe(true);
  });
  it('lädt nur ein, wenn sonst nichts offen ist, und höchstens zu einer Sache am Tag', () => {
    const steps = Object.fromEntries(Array.from({ length: 34 }, (_, i) => [addDays(T, -i - 1), i < 5 ? 4200 : 8600])), x = antwort(antwort({ ...s, steps, weights: [{ t: iso(T, '11:15'), kg: 90, src: 'waage' }] }, atDay(T, '11:13'), 'licht', 'ja', 0), atDay(T, '11:14'), 'licht', 'reicht');
    const erste = at(x, '14:00'); expect(erste).toMatchObject({ id: 'gehen', title: 'Schuhe an.', lad: true, sub: 'Sonst ist nichts offen. Den Rest entscheidest du an der Tür.' });
    const nein = antwort(gezeigt(x, atDay(T, '14:00'), 'gehen'), atDay(T, '14:01'), 'gehen', 'nein'); expect(at(nein, '14:02').id).toBe('frei'); expect(einladung(nein, atDay(T, '15:00'), true)).toBeNull();
    const morgen = addDays(T, 1), y = { ...nein, marks: { ...nein.marks, [morgen]: { up: iso(morgen, '11:00'), skip: ['licht', 'waage'] } } }; expect(at(y, '14:00', morgen).id).toBe('foto'); // was länger nicht dran war, kommt zuerst
  });
  it('bietet „noch mehr“ nur an, solange man dabei ist', () => {
    const steps = Object.fromEntries(Array.from({ length: 34 }, (_, i) => [addDays(T, -i - 1), i < 5 ? 4200 : 8600])), x = { ...s, steps, meals: [{ id: 'm', t: iso(T, '13:00'), name: 'x', kind: 'mahlzeit' as const, photo: 'p' }] };
    const los = antwort(gezeigt(x, atDay(T, '15:00'), 'gehen'), atDay(T, '15:05'), 'gehen', 'ja', 0); expect(einladung(los, atDay(T, '15:30'), true)).toBe('gehen'); expect(einladung(los, atDay(T, '17:30'), true)).toBeNull();
  });
  it('hält an freien Tagen den Mund', () => { const f = { ...s, marks: { [T]: { up: iso(T, '11:10'), frei: true } } }; expect(remindersFor(f, atDay(T, '11:30'), 1).filter((r) => dayKey(r.at) === T)).toEqual([]); expect(at(f, '14:00').id).toBe('frei'); });
});

describe('Nachrichten nach Kurs', () => {
  const an = (x: State, t = '05:30', days = 4) => remindersFor(x, atDay(T, t), days), s = pruefe(base({ sleep: spaet }), T);
  it('melden sich nur für das, was zählt', () => {
    const heute = an(s).filter((r) => dayKey(r.at) === T); expect(heute.map((r) => r.title)).toEqual(['Füße auf den Boden', 'Rollo hoch', 'Jetzt fasten? Fertig um 12:00']); expect(heute[1]).toMatchObject({ go: 'licht', g: 0, at: atDay(T, '11:40') });
    const ab = { ...s, kurs: { ...s.kurs!, hebel: 'abend' } }; expect(an(ab).filter((r) => dayKey(r.at) === T).map((r) => r.title)).toContain('Noch 15 Minuten');
  });
  it('warten mit dem Rollo, bis es hell ist, und lassen es im Dunkeln ganz', () => {
    const W = '2026-12-15', w = (now: string, up?: string) => { const x = pruefe(base({ sleep: naechte([...Array(5)].map(() => ['03:20', '11:10'] as const), W), ...(up ? { marks: { [W]: { up: iso(W, up) } } } : {}) }), W); return remindersFor({ ...x, plan: { ...x.plan, wake: { ...x.plan.wake, now } } }, atDay(W, '05:10'), 1).filter((r) => r.g != null).map((r) => clock(r.at)); };
    expect(w('11:15')).toEqual(['11:40']); const frueh = w('07:30'); expect(frueh).toHaveLength(1); expect(frueh[0]! > '08:00' && frueh[0]! < '08:30', frueh[0]).toBe(true); expect(w('05:00')).toEqual([]); expect(w('11:15', '17:30')).toEqual([]);
  });
  it('bieten bei Funkstille drei verschiedene Anfänge an, dann ist Ruhe', () => { const still = an(s).filter((r) => r.at > atDay(T, '05:00') && /draufstellen|kleine Sache|Rollo/.test(r.title) && r.g == null); expect(still.map((r) => dayKey(r.at))).toEqual([2, 4, 7].map((n) => addDays(T, n))); expect(new Set(still.map((r) => r.title)).size).toBe(3); expect(an({ ...s, reminders: { ...s.reminders, schritte: false } }).some((r) => r.go === 'licht' || r.go === 'waage')).toBe(false); });
  it('nennen jede Größe sauber', () => {
    for (let gr = 0; gr < groessen('licht'); gr++) { const n = [0, 3, 8, 15][gr]!, x = { ...s, spur: spur(...Array.from({ length: n }, (_, i) => tag(n - i, 'licht', { n: i < 3 ? 0 : i < 8 ? 1 : 2, g: i < 3 ? 0 : i < 8 ? 1 : 2 }))) }, m = an(x).find((r) => r.g != null)!; expect(m.g).toBe(gr); expect(`${m.title}|${m.body}`).not.toMatch(/\.\.|\.\|/); expect(m.body).toMatch(/\.$/); }
    const ab = { ...s, kurs: { ...s.kurs!, hebel: 'abend' } }; expect(an(ab).find((r) => /Boden/.test(r.title))!.body).toBe('Ziel 11:15.'); expect(an(s).find((r) => /Boden/.test(r.title))!.body).toBe('Ziel 11:15. Dann Rollo hoch.');
  });
  it('hören auch nach einer Pause auf, wenn nichts kommt', () => {
    let x = setzeKurs(base({ sleep: spaet, weights: [{ t: iso(addDays(T, -6), '10:00'), kg: 90, src: 'waage' }] }), T, 'wieder', lage(base(), T)); const kam: boolean[] = [];
    for (let i = 0; i < 7; i++) { const d = addDays(T, i); kam.push(remindersFor(x, atDay(d, '05:10'), 1).some((r) => r.go === 'waage' && r.body.includes('Der Rest wartet'))); x = pruefe(x, addDays(d, 1)); }
    expect(kam).toEqual([true, true, true, false, false, false, false]); expect(x.kurs!.id).toBe('wieder');
    expect(nextStep({ ...x, marks: { [T]: { skip: ['waage'] } } }, atDay(T, '17:00'))).toMatchObject({ title: 'Dann morgen.' });
  });
  it('kommen als kleiner Schritt höchstens einmal am Tag', () => { for (const id of RANG) for (const h of KURSE[id].hebel) { const klein = an({ ...s, kurs: { ...s.kurs!, id, hebel: h.id } }).filter((r) => r.go === 'licht' || r.go === 'waage' || r.go === 'heute').map((r) => dayKey(r.at)); expect(new Set(klein).size, `${id} ${h.id}`).toBe(klein.length); } });
  it('passen in jedem Kurs zugeklappt auf den Sperrbildschirm und werden nie mehr als sechs am Tag', () => {
    for (const id of RANG) for (const h of KURSE[id].hebel) { const x = { ...s, kurs: { ...s.kurs!, id, hebel: h.id } }, r = an(x); expect(new Set(r.map((q) => q.id)).size).toBe(r.length); for (const q of r) { expect(q.title.length, q.title).toBeLessThanOrEqual(30); expect(q.body.length, q.body).toBeLessThanOrEqual(38); } for (let i = 0; i < 4; i++) expect(r.filter((q) => dayKey(q.at) === addDays(T, i)).length, `${id} ${h.id}`).toBeLessThanOrEqual(id === 'laeuft' || id === 'kueche' || id === 'steht' ? 6 : 5); }
  });
});

describe('Zusammenfassung für Claude', () => {
  it('nennt Kurs, kleine Schritte und Nutzung', () => {
    const s = pruefe(base({ sleep: spaet, spur: { ...spur(...[1, 2, 3, 4].map((n) => tag(n, 'licht', { n: n === 4 ? -1 : 0, t: 376 }))), [T]: { auf: [370, 500], wo: { heute: 3, schlaf: 1 } } } }), T), t = summary(s, atDay(T, '12:00'));
    expect(t).toMatch(/Kurs: Früher schlafen \(Hebel morgen\) seit .*eingeschlafen 03:30.*Zu Beginn 03:30, jetzt 03:30\./); expect(t).toMatch(/Kleine Schritte: Licht 3 von 4, meist 11:20\./); expect(t).toMatch(/App offen an 1 Tagen\. Seiten: heute 3, schlaf 1\./); expect(t).not.toMatch(/NaN|undefined|null/);
    expect(summary(base(), atDay(T, '12:00'))).not.toMatch(/Kurs|Kleine Schritte|App offen/);
  });
});

describe('Worte', () => {
  it('sagen für jeden Kurs und Hebel, was die App sieht und was sie will', () => {
    for (const daten of [base({ sleep: spaet }), base({ sleep: kurz }), base()]) for (const id of RANG) for (const h of KURSE[id].hebel) {
      const s = setzeKurs(daten, T, id, lage(daten, T), { hebel: h.id }), g = grund(id, lage(s, T)), a = ansage(s); expect(g.length).toBeGreaterThan(20); expect(g.length, g).toBeLessThan(150); expect(a.length).toBeGreaterThan(20); expect(a.length, a).toBeLessThan(140);
      for (const t of [g, a, stand(s, T)]) expect(t).not.toMatch(/NaN|undefined|null|Infinity|!/); if (id !== 'laeuft') expect(a).not.toMatch(/Nichts ändern/); expect(typeof geschafft(s, id, lage(s, T))).toBe('boolean');
    }
  });
  it('erklären auf der Karte, warum die App wechselt', () => {
    const s = pruefe(base({ sleep: spaet }), T), mit = (id: KursId, hebel: string, log: Partial<KursLog>, seit = T) => karte({ ...s, kurs: { id, hebel, seit, ab: T, vorher: null, log: [{ id: 'rhythmus', hebel: 'morgen', von: '2026-06-01', bis: T, vorher: 570, nachher: 520, warum: 'wirkt', ...log } as KursLog] } }, T);
    expect(karte(s, T)).toEqual({ kopf: 'Dein Kurs: Früher schlafen', text: 'Du schläfst lang genug, meist 7 h 50. Aber erst ab etwa 03:30.\n\nEs zählt nur der Morgen: auf bis 11:15, dann Rollo hoch. Der Morgen zieht den Abend nach.' });
    expect(mit('rhythmus', 'morgen', {}, '2026-06-01')).toEqual({ kopf: 'Es bewegt sich: Früher schlafen', text: 'Eingeschlafen meist um 02:40, vorher um 03:30. Weiter so.' });
    expect(mit('rhythmus', 'abend', { warum: 'kam-nicht-an' }, '2026-06-01').text).toMatch(/^Nicht angekommen: der Morgen\.\n\nJetzt der Abend: Bildschirm aus bis/); expect(mit('rhythmus', 'essen', { hebel: 'abend', warum: 'half-nicht' }, '2026-06-01')).toMatchObject({ kopf: 'Früher schlafen, anderer Hebel', text: expect.stringMatching(/^Gemacht, aber ohne Wirkung: der Abend\.\n\nJetzt das Essen/) });
    expect(mit('laeuft', 'halten', { warum: 'geschafft', nachher: 350 })).toEqual({ kopf: 'Geschafft: Früher schlafen', text: 'Eingeschlafen meist um 23:50, vorher um 03:30.\n\nNichts ändern. Wiegen, Licht, weiter so.' }); expect(mit('gehen', 'tuer', { warum: 'geschafft', nachher: 350 }).text).toMatch(/Als Nächstes: Mehr gehen\. .*Schuhe an/); expect(mit('schlaf', 'abend', { warum: 'dringender' }).kopf).toBe('Neuer Kurs: Mehr schlafen');
    for (const id of RANG) for (const h of KURSE[id].hebel) for (const warum of Object.keys(AUSGANG) as Ausgang[]) for (const alt of RANG) { const x = karte({ ...s, kurs: { id, hebel: h.id, seit: T, ab: T, vorher: 1, log: [{ id: alt, hebel: KURSE[alt].hebel[0]!.id, von: T, bis: T, vorher: 3, nachher: 2, warum }] } }, T); expect(`${x.kopf} ${x.text}`).not.toMatch(/NaN|undefined|null|  /); expect(x.kopf.length).toBeLessThan(44); expect(x.text.length).toBeGreaterThan(8); }
  });
  it('nennen den Grund hinter kurzen Nächten: spät eingeschlafen und früh raus', () => {
    const davor = naechte([['03:30', '07:40'], ['03:10', '07:50'], ['04:00', '08:20'], ['03:20', '08:00'], ['03:00', '07:30']], addDays(T, -5)), s = pruefe(base({ sleep: [...davor, ...spaet] }), T), g = grund('rhythmus', lage(s, T));
    expect(s.kurs!.id).toBe('rhythmus'); expect(g).toBe('Du schläfst erst gegen 03:30 ein. Kannst du liegen bleiben, reicht es. Sonst nicht: 5 der letzten 10 Nächte waren kürzer als 5 h 30.');
    const spaeter = naechte([['06:30', '11:20'], ['06:10', '11:10'], ['07:00', '11:50'], ['06:20', '11:30'], ['06:00', '11:10']], addDays(T, -5)); expect(lage(base({ sleep: [...spaeter, ...spaet] }), T).knapp).toBeNull(); // kurz, weil spät eingeschlafen
  });
  it('nennen den Fortschritt, aber keinen Rückschritt', () => {
    const s = pruefe(base({ sleep: [...spaet.slice(0, 4), ...naechte([['02:20', '10:30']])] }), T); expect(stand(s, T)).toBe('eingeschlafen 02:20, 1 h 10 früher als sonst'); const t = pruefe(base({ sleep: [...spaet.slice(0, 4), ...naechte([['04:40', '11:30']])] }), T); expect(stand(t, T)).toBe('eingeschlafen 04:40');
  });
  it('belegen, was sie behaupten', () => { expect(KURSBELEGE).toHaveLength(4); for (const b of KURSBELEGE) { expect(b.links[0]![1]).toMatch(/^https:\/\/doi\.org\/10\./); expect(b.text.length).toBeLessThan(260); } });
});

describe('Ein halbes Jahr mit erfundenen Menschen', () => {
  const zufall = (z: number) => () => (z = (z * 16807) % 2147483647) / 2147483647;
  const lebe = (wie: { ja: number; bett: number; wirkt: number }, saat: number) => {
    const u = zufall(saat); let s = base({ sleep: [] }), bett = wie.bett, wechsel = 0, angeboten = [0, 0]; const kurse = new Set<string>();
    for (let i = 0; i < 180; i++) {
      const day = addDays('2026-01-05', i), b = Math.round(bett + (u() - 0.5) * 80), dauer = 430 + (u() - 0.5) * 60, bed = new Date(atDay(addDays(day, -1), '18:00').getTime() + b * 60_000), wake = new Date(bed.getTime() + dauer * 60_000);
      s = { ...s, sleep: [...s.sleep, { bed: bed.toISOString(), wake: wake.toISOString(), min: Math.round(dauer), src: 'garmin' }], marks: { ...s.marks, [day]: { up: wake.toISOString() } } };
      const eigentlich = (k: State['kurs']) => { const x = k?.davor ?? k; return x && `${x.id}.${x.hebel}`; }, alt = eigentlich(s.kurs); s = pruefe(s, day); s = { ...s, plan: schirmLeiter(s, day) }; if (alt && !alt.startsWith('wieder') && alt !== eigentlich(s.kurs)) wechsel++; kurse.add(s.kurs!.id);
      let gemacht = 0; for (const t of ['11:30', '12:30', '14:00', '18:45', '20:00', '23:30', '02:50']) { const now = atDay(day, t), x = nextStep(s, now), k = x.klein; expect(x.title.length).toBeGreaterThan(3); if (!k) continue; angeboten[i < 90 ? 0 : 1]!++; s = gezeigt(s, now, k.art); if (u() < wie.ja) { s = antwort(s, now, k.art, 'ja', k.g); gemacht++; } }
      if (gemacht && s.kurs!.id === 'rhythmus') bett = Math.max(330, bett - wie.wirkt * u());
    }
    return { s, wechsel, angeboten, kurse, bett };
  };
  it('wer mitmacht und bei wem es wirkt, der kommt an', () => { const r = lebe({ ja: 0.7, bett: 560, wirkt: 6 }, 7); expect(r.bett).toBeLessThan(400); expect(r.s.kurs!.log.some((l) => l.warum === 'wirkt' || l.warum === 'geschafft')).toBe(true); expect(r.kurse.has('laeuft') || r.kurse.has('steht') || r.kurse.has('gehen')).toBe(true); });
  it('wer nichts macht, wird nicht bombardiert', () => { const r = lebe({ ja: 0, bett: 560, wirkt: 0 }, 11); expect(r.angeboten[1]).toBeLessThanOrEqual(r.angeboten[0]! * 1.15); expect(r.angeboten[1]! / 90).toBeLessThan(3.2); expect(r.s.kurs!.log.every((l) => l.warum !== 'wirkt')).toBe(true); });
  it('wechselt nie hektisch', () => { for (const saat of [3, 5, 13, 21]) for (const ja of [0, 0.3, 0.8]) { const r = lebe({ ja, bett: 520, wirkt: 3 }, saat); expect(r.wechsel, `${saat} ${ja}`).toBeLessThanOrEqual(26); } });
});
