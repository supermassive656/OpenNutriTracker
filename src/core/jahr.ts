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
