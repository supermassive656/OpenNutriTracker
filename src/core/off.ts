// Lebensmittel aus Open Food Facts (ODbL). Nur Name, kcal und Eiweiß.
export interface Hit { code: string; name: string; brand: string; kcal100: number; prot100?: number; serving?: number }
type Get = (url: string) => Promise<unknown>;
const F = 'code,product_name,product_name_de,brands,nutriments,serving_quantity';

export function toHit(p: Record<string, unknown> | undefined): Hit | null {
  if (!p) return null;
  const n = (p.nutriments ?? {}) as Record<string, unknown>, num = (x: unknown) => { const v = Number(x); return x != null && x !== '' && Number.isFinite(v) ? v : undefined; };
  const kcal = num(n['energy-kcal_100g']) ?? (num(n['energy-kj_100g']) ?? num(n.energy_100g) ?? NaN) / 4.184;
  const name = String(p.product_name_de || p.product_name || '').trim();
  if (!name || !Number.isFinite(kcal) || kcal < 0 || kcal > 950) return null;
  const brand = (Array.isArray(p.brands) ? p.brands : String(p.brands ?? '').split(','))[0];
  const h: Hit = { code: String(p.code ?? ''), name, brand: String(brand ?? '').trim(), kcal100: Math.round(kcal) };
  const pr = num(n.proteins_100g), s = num(p.serving_quantity);
  if (pr != null) h.prot100 = Math.round(pr * 10) / 10;
  if (s && s > 0 && s < 2000) h.serving = Math.round(s);
  return h;
}
export async function byCode(code: string, get: Get): Promise<Hit | null> {
  const j = (await get(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${F}`)) as { product?: Record<string, unknown> };
  return toHit(j.product);
}
/** Erst die schnelle Suche von Open Food Facts, bei Ausfall die alte. */
export async function byName(q: string, get: Get): Promise<Hit[]> {
  const t = encodeURIComponent(q);
  let list: Record<string, unknown>[] | undefined;
  try { list = ((await get(`https://search.openfoodfacts.org/search?q=${t}&langs=de,en&page_size=30&fields=${F}`)) as { hits?: Record<string, unknown>[] }).hits; } catch { /* unten weiter */ }
  list ??= ((await get(`https://world.openfoodfacts.org/cgi/search.pl?action=process&json=1&page_size=30&search_simple=1&fields=${F}&search_terms=${t}`)) as { products?: Record<string, unknown>[] }).products;
  const seen = new Set<string>();
  return (list ?? []).map(toHit).filter((x): x is Hit => { if (!x) return false; const k = `${x.name}|${x.brand}|${x.kcal100}`.toLowerCase(); return !seen.has(k) && !!seen.add(k); });
}
export const portion = (h: Hit, gram: number) => ({ kcal: Math.round((h.kcal100 * gram) / 100), prot: h.prot100 == null ? undefined : Math.round((h.prot100 * gram) / 100) });
