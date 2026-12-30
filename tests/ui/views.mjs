const T = '2026-12-30T', tab = (name) => async (p) => { await p.getByRole('navigation').getByRole('button', { name, exact: true }).click(); };
const tap = (...names) => async (p) => { for (const n of names) await p.getByRole('button', { name: n }).first().click(); };
const seq = (...f) => async (p) => { for (const g of f) await g(p); };
const day = T + '13:05:40+01:00', eve = T + '20:40:10+01:00', eat = { fasting: false };
export default [
  { name: 'heute-nacht', at: T + '03:20:12+01:00' },
  { name: 'heute-morgen', at: T + '08:58:04+01:00' },
  { name: 'heute-mittag', at: day, demo: eat },
  { name: 'heute-abend', at: T + '18:10:33+01:00', demo: eat },
  { name: 'heute-blau', at: T + '16:50:33+01:00', demo: eat },
  { name: 'heute-spaet', at: T + '23:12:33+01:00', demo: { startKg: 107, goalKg: 82, days: 90, perDay: 0.1 } },
  { name: 'gewicht', at: day, demo: { kcal: true }, go: tab('Gewicht'), full: true },
  { name: 'gewicht-dunkel', at: eve, demo: { days: 100 }, go: seq(tab('Gewicht'), async (p) => { await p.getByRole('radio', { name: 'Alles' }).click(); }), full: true },
  { name: 'gewicht-leer', at: day, demo: eat, patch: (s) => { s.weights = []; }, go: tab('Gewicht') },
  { name: 'essen', at: day, demo: { kcal: true, fasting: false }, go: tab('Essen'), full: true },
  { name: 'essen-zeit', at: eve, go: tab('Essen'), full: true },
  { name: 'schlaf', at: day, go: tab('Schlaf'), full: true },
  { name: 'schlaf-dunkel', at: eve, go: seq(tab('Schlaf'), async (p) => { await p.getByRole('radio', { name: '28 Nächte' }).click(); }), full: true },
  { name: 'mehr', at: day, go: tab('Mehr'), full: true },
  { name: 'blatt-fasten', at: eve, go: tap('Beenden') },
  { name: 'fasten-stadien', at: eve, go: tap('Beenden', 'Was wann passiert') },
  { name: 'muster', at: day, demo: { fasting: false, days: 120 }, go: seq(tab('Mehr'), tap(/^Muster/)), h: 1500 },
  { name: 'blatt-faststart', at: day, demo: eat, go: tap(/^Fasten starten/) },
  { name: 'plan-abend', at: T + '18:48:10+01:00', demo: eat, go: tap(/^Fasten starten/) },
  { name: 'plan-frueh', at: T + '11:20:10+01:00', demo: eat, go: tap(/^Fasten starten/) },
  { name: 'blatt-essen', at: day, demo: { kcal: true, fasting: false }, go: seq(tab('Essen'), tap('Eintragen')) },
  { name: 'blatt-essen2', at: day, demo: { kcal: true, fasting: false }, go: seq(tab('Essen'), tap('Eintragen', 'Etwas anderes')) },
  { name: 'blatt-wiegen', at: day, go: seq(tab('Gewicht'), tap('Wiegen')) },
  { name: 'blatt-wiegen2', at: day, go: seq(tab('Gewicht'), tap('Wiegen'), async (p) => { await p.getByRole('button', { name: 'Fertig' }).waitFor({ timeout: 15000 }); }) },
  { name: 'blatt-plan', at: day, go: seq(tab('Mehr'), tap('Tageszeiten')) },
  { name: 'blatt-claude', at: day, go: seq(tab('Mehr'), tap(/^Claude/)) },
  { name: 'blatt-waage', at: day, go: seq(tab('Mehr'), tap(/^Waage/)) },
  { name: 'blatt-laden', at: day, go: seq(tab('Mehr'), tap('Sichern und laden')) },
  { name: 'blatt-health', at: day, go: seq(tab('Mehr'), tap(/^Uhr und FDDB/)) },
  { name: 'blatt-fddb', at: day, go: seq(tab('Essen'), tap(/^Aus FDDB/)) },
  { name: 'blatt-module', at: eve, go: seq(tab('Mehr'), tap('Bereiche und Aussehen')) },
  { name: 'blatt-wer', at: eve, go: seq(tab('Mehr'), tap('Größe, Start und Ziel')) },
  { name: 'blatt-erinnern', at: eve, go: seq(tab('Mehr'), tap(/^Erinnerungen/)) },
  { name: 'blatt-training', at: eve, go: seq(tab('Mehr'), tap(/^McGill/)) },
  { name: 'blatt-training2', at: eve, go: seq(tab('Mehr'), tap(/^McGill/, 'Los'), (p) => p.waitForTimeout(9500)) },
  { name: 'blatt-notiz', at: eve, go: seq(tab('Mehr'), tap('Aufschreiben')) },
  { name: 'blatt-schlaf', at: day, go: seq(tab('Schlaf'), tap('Nacht von Hand eintragen')) },
  { name: 'blatt-uebungen', at: day, go: seq(tab('Mehr'), tap('Übungen und Tage')) },
  { name: 'blatt-ueber', at: day, go: seq(tab('Mehr'), tap(/^Über die App/)) },
  { name: 'woche-heute', at: '2027-01-03T20:10:00+01:00', patch: (s) => { s.modules.training = false; s.focus = { text: 'Jeden Tag vor 12 einmal raus', since: '2026-12-27' }; } },
  { name: 'woche-blatt', at: '2027-01-03T20:10:00+01:00', patch: (s) => { s.modules.training = false; }, go: async (p) => { await p.locator('.jetzt').getByRole('button', { name: 'Ansehen' }).click(); } },
  { name: 'blatt-suche', at: day, demo: { kcal: true, fasting: false }, go: async (p) => {
    const hit = (code, product_name, brands, kcal, prot) => ({ code, product_name, brands: [brands], nutriments: { 'energy-kcal_100g': kcal, proteins_100g: prot } });
    await p.route('**/search.openfoodfacts.org/**', (r) => r.fulfill({ json: { hits: [hit('1', 'Skyr Natur', 'Beispielmarke', 63, 11), hit('2', 'Skyr Vanille', 'Beispielmarke', 78, 9.6), hit('3', 'Skyr Heidelbeere mit einem ziemlich langen Namen', 'Zweite Marke', 84, 9)] }, headers: { 'access-control-allow-origin': '*' } }));
    await seq(tab('Essen'), tap('Eintragen', 'Etwas anderes', 'Produkt suchen'))(p); await p.getByRole('searchbox').fill('Skyr'); await p.keyboard.press('Enter'); await p.getByText('Skyr Natur').waitFor(); } },
  { name: 'blatt-menge', at: day, demo: { kcal: true, fasting: false }, go: async (p) => {
    await p.route('**/search.openfoodfacts.org/**', (r) => r.fulfill({ json: { hits: [{ code: '1', product_name: 'Skyr Natur', brands: ['Beispielmarke'], nutriments: { 'energy-kcal_100g': 63, proteins_100g: 11 } }] }, headers: { 'access-control-allow-origin': '*' } }));
    await seq(tab('Essen'), tap('Eintragen', 'Etwas anderes', 'Produkt suchen'))(p); await p.getByRole('searchbox').fill('Skyr'); await p.keyboard.press('Enter'); await p.getByText('Skyr Natur').click(); } },
  { name: 'blatt-aendern', at: day, demo: { kcal: true, fasting: false }, go: seq(tab('Essen'), tap(/^Teller warm/)) },
  { name: 'blatt-fasten-alt', at: eve, go: seq(tab('Essen'), async (p) => { const g = p.locator('svg[aria-label^="Gefastete"]'); await g.evaluate((x) => x.scrollIntoView({ block: 'center' })); const b = await g.boundingBox(); await p.mouse.click(b.x + b.width * 0.6, b.y + b.height * 0.5); }, tap('Ändern')) },
  { name: 'post', at: day, demo: { fasting: false }, go: async (p) => { await p.evaluate(() => {}); } },
  { name: 'start', at: day, empty: true },
  { name: 'start-fragen', at: eve, empty: true, go: tap('Ohne Datei'), full: true },
];
