// Welche Jahreszeit zeigt das Foto an einem Tag? In den letzten zwölf Tagen vor dem Wechsel
// blendet die nächste schon langsam ein, damit sich das Bild nie sprunghaft ändert.
export type Jahr = [id: string, von: string][]; // von = "MM-TT"
const BLENDE = 12;
const tag = (m: number, t: number) => Date.UTC(2001, m, t) / 864e5;

export function jahreszeit(jahr: Jahr, d: Date): { a: string; b: string; mix: number } {
  const x = tag(d.getMonth(), d.getMonth() === 1 ? Math.min(28, d.getDate()) : d.getDate());
  const o = jahr.map(([id, von]) => { const [m, t] = von.split('-').map(Number); return { id, t: tag(m! - 1, t!) }; }).sort((p, q) => p.t - q.t);
  if (o.length < 2) return { a: o[0]?.id ?? '', b: o[0]?.id ?? '', mix: 0 };
  let k = o.findIndex((p) => p.t > x) - 1; if (k < 0) k = o.length - 1;
  const n = o[(k + 1) % o.length]!, rest = (n.t - x + 365) % 365;
  return { a: o[k]!.id, b: n.id, mix: o[k]!.id === n.id ? 0 : Math.max(0, Math.min(1, 1 - rest / BLENDE)) };
}

type Farbe = [number, number, number];
/** Ein Bild samt Maske. `himmel`: bei Tagbildern oben und unten, bei Nachtbildern oben, Mitte, unten (linear). */
export interface Bildplatte { datei: string; maske: string; himmel: Farbe[] }
export interface Saison { id: string; tag: Bildplatte; nacht?: Bildplatte }
/** Was gerade zu sehen ist: höchstens zwei Bilder, `mix` blendet vom ersten zum zweiten. `eigen` heißt: bringt Nacht und
 *  Laternen selbst mit. `lampen` heißt: Es gibt kein Nachtbild, das Laternenlicht wird gerechnet. */
export interface Wahl { a: Bildplatte; b: Bildplatte; mix: number; eigen: [number, number]; lampen: [number, number] }

/** Zwischen Dämmerung und Dunkelheit geht das Tagbild ins Nachtbild über. */
export const nachtanteil = (elev: number) => { const t = Math.max(0, Math.min(1, (-1.5 - elev) / 6.5)); return t * t * (3 - 2 * t); };

export function wahl(platten: Saison[], jahr: Jahr, d: Date, elev: number): Wahl {
  const j = jahreszeit(jahr, d), von = (id: string) => platten.find((p) => p.id === id) ?? platten[0]!, s = von(j.a), t = j.mix > 0 ? von(j.b) : s, n = nachtanteil(elev), l = (x: Saison) => (x.nacht ? 0 : 1);
  if (n > 0 && n < 1 && (s.nacht || t.nacht)) { const m = j.mix < 0.5 ? s : t; return { a: m.tag, b: m.nacht ?? m.tag, mix: m.nacht ? n : 0, eigen: [0, m.nacht ? 1 : 0], lampen: [l(m), l(m)] }; }
  const nachts = n >= 1, bild = (x: Saison) => (nachts && x.nacht ? x.nacht : x.tag), e = (x: Saison) => (nachts && x.nacht ? 1 : 0);
  return { a: bild(s), b: bild(t), mix: s === t ? 0 : j.mix, eigen: [e(s), e(t)], lampen: [l(s), l(t)] };
}
