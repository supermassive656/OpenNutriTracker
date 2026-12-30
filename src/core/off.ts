// Lebensmittel aus Open Food Facts (ODbL). Nur Name, kcal und Eiweiß.
export interface Hit { code: string; name: string; brand: string; kcal100: number; prot100?: number; serving?: number }
type Get = (url: string) => Promise<unknown>;
const F = 'code,product_name,product_name_de,brands,nutriments,serving_quantity,countries_tags,popularity_key';

export function toHit(p: Record<string, unknown> | undefined): Hit | null {
  if (!p) return null;
  const n = (p.nutriments ?? {}) as Record<string, unknown>, num = (x: unknown) => { const v = Number(x); return x != null && x !== '' && Number.isFinite(v) ? v : undefined; };
  const kcal = num(n['energy-kcal_100g']) ?? (num(n['energy-kj_100g']) ?? num(n.energy_100g) ?? NaN) / 4.184;
  const name = String(p.product_name_de || p.product_name || '').trim();
  if (!name || !Number.isFinite(kcal) || kcal < 0 || kcal > 950) return null;
  // Die Suche liefert Marken als Kürzel wie "xx:k-classic".
  const raw = String((Array.isArray(p.brands) ? p.brands : String(p.brands ?? '').split(','))[0] ?? '').trim(), tag = /^[a-z]{2}:/.test(raw);
  const brand = tag ? raw.slice(3).replace(/-/g, ' ').replace(/(^|\s)\p{Ll}/gu, (c) => c.toUpperCase()) : raw;
  const h: Hit = { code: String(p.code ?? ''), name, brand: brand.trim(), kcal100: Math.round(kcal) };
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
  try { list = ((await get(`https://search.openfoodfacts.org/search?q=${t}&langs=de,en&page_size=100&fields=${F}`)) as { hits?: Record<string, unknown>[] }).hits; } catch { /* unten weiter */ }
  list ??= ((await get(`https://world.openfoodfacts.org/cgi/search.pl?action=process&json=1&page_size=60&search_simple=1&fields=${F}&search_terms=${t}`)) as { products?: Record<string, unknown>[] }).products;
  // Passender Name zuerst, dann was es hier zu kaufen gibt, dann was oft gescannt wird.
  const words = q.toLowerCase().split(/\s+/).filter(Boolean), rank = (p: Record<string, unknown>) => {
    const name = `${p.product_name_de ?? ''} ${p.product_name ?? ''} ${p.brands ?? ''}`.toLowerCase();
    return (words.every((w) => name.includes(w)) ? 0 : 2) + (Array.isArray(p.countries_tags) && p.countries_tags.includes('en:germany') ? 0 : 1);
  };
  const sorted = (list ?? []).map((p, i) => ({ p, i, r: rank(p), n: Number(p.popularity_key) || 0 })).sort((a, b) => a.r - b.r || b.n - a.n || a.i - b.i).map((x) => x.p);
  const seen = new Set<string>();
  return sorted.map(toHit).filter((x): x is Hit => { if (!x) return false; const k = `${x.name}|${x.brand}|${x.kcal100}`.toLowerCase(); return !seen.has(k) && !!seen.add(k); }).slice(0, 30);
}
export const portion = (h: Hit, gram: number) => ({ kcal: Math.round((h.kcal100 * gram) / 100), prot: h.prot100 == null ? undefined : Math.round((h.prot100 * gram) / 100) });
