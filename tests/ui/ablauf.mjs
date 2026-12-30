// Ein ganzer Tag als neuer Nutzer, durchgeklickt im fertigen Build: node tests/ui/ablauf.mjs
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import assert from 'node:assert/strict';
const server = await preview({ preview: { port: 5198 }, logLevel: 'error' });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--lang=de-DE'], env: { ...process.env, LANGUAGE: 'de' } });
const ctx = await browser.newContext({ viewport: { width: 412, height: 892 }, locale: 'de-DE', timezoneId: 'Europe/Berlin', reducedMotion: 'reduce' });
const page = await ctx.newPage(), errors = [];
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const at = async (t) => { await page.waitForTimeout(450); await page.goto(`http://localhost:5198/?t=${encodeURIComponent(t + '+01:00')}`); await page.waitForSelector('nav, .start'); };
const st = async () => { await page.waitForTimeout(420); return page.evaluate(() => ['stand-a.json', 'stand-b.json'].map((k) => JSON.parse(localStorage.getItem(k) ?? 'null')).filter(Boolean).sort((a, b) => b.n - a.n)[0]?.state); };
const btn = (n) => page.getByRole('button', { name: n }).first(), step = () => page.locator('.jetzt h2').innerText();
const setup = { profile: { height: 180, birthYear: 1985, male: true, startKg: 95, startDay: '2026-10-01', goalKg: 80, restart: true }, plan: { eatFrom: '12:00', eatTo: '18:30', dinner: '18:00', screensOff: '00:15', wake: { now: '10:30', goal: '07:30', step: 30, need: 3, since: '2026-12-30', from: '10:30' } }, weights: [{ t: '2026-10-01T08:00:00+02:00', kg: 95, src: 'import' }] };
let n = 0; const ok = (m) => console.log(`${++n}. ${m}`);

await at('2026-12-30T10:20:00');
await btn('Text einfügen').click(); await page.locator('textarea').fill('Hier ist deine Einrichtung:\n```json\n' + JSON.stringify(setup) + '\n```\nViel Erfolg'); await btn('Übernehmen').click();
assert.equal(await step(), 'Aufstehen'); ok('Einrichtung aus eingefügtem Text');
await btn('Ich bin auf').click(); assert.equal(await step(), 'Auf die Waage'); ok('Aufgestanden');
await btn('Wiegen').click(); const fertig = page.getByRole('button', { name: 'Fertig', exact: true }); await fertig.waitFor({ timeout: 15000 }); await fertig.click();
let s = await st(); assert.equal(s.weights.length, 2); assert.equal(s.profile.restart, false); assert.equal(s.profile.startKg, s.weights[1].kg); assert.equal(s.profile.startDay, '2026-12-30'); ok(`Gewogen: ${s.weights[1].kg} kg, das ist der neue Start`);
assert.equal(await step(), 'Raus ans Licht'); await btn('Los').click(); s = await st(); assert.ok(s.marks['2026-12-30'].out); ok(`Danach: ${await step()}`);

await at('2026-12-30T12:20:00'); assert.equal(await step(), 'Mittagessen'); await page.locator('.jetzt').getByRole('button', { name: 'Eintragen' }).click(); await btn(/^Teller warm/).click();
s = await st(); assert.equal(s.meals.length, 1); assert.equal(s.meals[0].kcal, undefined); ok('Mittagessen mit einem Tipp, ohne Kalorien');
await at('2026-12-30T15:30:00'); assert.equal(await step(), 'Snack'); await btn('Heute nicht').click(); assert.notEqual(await step(), 'Snack'); await btn('Zurück').click(); assert.equal(await step(), 'Snack'); ok('„Heute nicht“ und zurückgenommen');
await at('2026-12-30T18:10:00'); assert.equal(await step(), 'Abendessen'); await page.locator('.jetzt').getByRole('button', { name: 'Eintragen' }).click(); await btn(/^Brot belegt/).click();
assert.equal(await step(), 'Fasten starten'); await page.locator('.jetzt').getByRole('button', { name: 'Start', exact: true }).click(); s = await st(); assert.equal(s.fasts.length, 1); assert.equal(s.fasts[0].start, s.meals[1].t); ok('Fasten läuft ab der letzten Mahlzeit');
await at('2026-12-30T18:40:00'); await page.getByRole('navigation').getByRole('button', { name: 'Essen' }).click(); await btn('Eintragen').click(); await btn(/^Kleine Süß/).click(); s = await st(); assert.equal(s.fasts.length, 1); assert.equal(s.fasts[0].start, s.meals[2].t); ok('Nachtisch innerhalb einer Stunde: Beginn rückt nach');
await at('2026-12-30T23:50:00'); assert.match(await step(), /^Noch 25 Min/); await btn('Kopf leeren').click(); await page.locator('textarea').fill('Steuer nicht vergessen'); await btn('Speichern').click(); s = await st(); assert.equal(s.notes[0].text, 'Steuer nicht vergessen'); ok('Kopf geleert');
await at('2026-12-31T00:20:00'); assert.equal(await step(), 'Bildschirm aus.'); assert.equal(await page.locator('.fenster').count(), 0); await btn('Wecker stellen').click(); s = await st(); assert.ok(s.marks['2026-12-30'].off); ok('Nacht: nur noch ein Knopf');
await at('2026-12-31T10:28:00'); assert.equal(await step(), 'Aufstehen'); await btn('Ich bin auf').click(); s = await st(); assert.equal(s.sleep.length, 1); assert.ok(Math.abs(s.sleep[0].min - 593) < 3, String(s.sleep[0].min)); ok(`Schlaf aus zwei Tipps: ${s.sleep[0].min} Minuten`);
await at('2026-12-31T12:30:00'); await btn('Beenden').click(); await btn('Jetzt beenden').click(); s = await st(); assert.ok(s.fasts[0].end); assert.ok(Math.abs((Date.parse(s.fasts[0].end) - Date.parse(s.fasts[0].start)) / 36e5 - 17.83) < 0.05); ok('Fasten beendet nach 17 h 50');

// Drei gute Morgen: Das Ziel rückt vor
await at('2027-01-01T10:15:00'); await btn('Ich bin auf').click(); s = await st(); assert.equal(s.plan.wake.now, '10:00'); assert.equal(s.plan.wake.since, '2027-01-02'); ok('Dritter Morgen in Folge: Ab morgen gilt 10:00');

// FDDB-Datei
await page.getByRole('navigation').getByRole('button', { name: 'Essen' }).click(); await btn(/^Aus FDDB/).click();
const csv = 'datum_tag_monat_jahr_stunde_minute;bezeichnung;fett_g;kh_g;protein_g;kj;kj_aktivitaeten\n"30.12.2026 12:15";"450 g Grüner Bohneneintopf";12,1;40;22,5;1.850,5;0\n"30.12.2026 19:00";"Käsebrot";9;30;14;1400;0\n"30.12.2026 17:00";"Radfahren";0;0;0;0;900\n';
await page.locator('input[type=file]').setInputFiles({ name: 'fddb.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'latin1') });
s = await st(); assert.equal(s.modules.essen, 'kcal'); const f = s.meals.filter((m) => m.kcal); assert.equal(f.length, 2); assert.equal(f[0].kcal, 442); assert.equal(f[0].name, '450 g Grüner Bohneneintopf'); ok('FDDB-Tagebuch eingelesen, Umlaute stimmen');

// Sicherung und Rückweg
const before = await st(); await page.evaluate(() => localStorage.clear()); await page.goto('about:blank');
await at('2027-01-01T11:00:00'); await btn('Text einfügen').click(); await page.locator('textarea').fill(JSON.stringify(before)); await btn('Übernehmen').click(); s = await st();
assert.deepEqual(s.meals, before.meals); assert.deepEqual(s.fasts, before.fasts); assert.deepEqual(s.weights, before.weights); assert.equal(s.plan.wake.now, '10:00'); ok('Sicherung vollständig zurückgeholt');

// Von Hand wiegen: Das Feld hat sofort den Fokus
await page.getByRole('navigation').getByRole('button', { name: 'Gewicht' }).click(); await btn('Von Hand').click(); await page.waitForTimeout(150); await page.keyboard.type('93,4'); await btn('Speichern').click(); s = await st(); assert.equal(s.weights.at(-1).kg, 93.4); ok('Gewicht von Hand, ohne erst ins Feld zu tippen');

// Falsche Eingaben
await page.getByRole('navigation').getByRole('button', { name: 'Mehr' }).click(); await btn('Sichern und laden').click(); await page.locator('textarea').fill('Hallo'); await btn('Übernehmen').click(); assert.match(await page.locator('.fehler').innerText(), /nichts anfangen/); const same = await st(); assert.equal(same.meals.length, s.meals.length); ok(`Unsinn wird abgelehnt: „${await page.locator('.fehler').innerText()}“`);
await page.keyboard.press('Escape'); assert.equal(await page.locator('[role=dialog]').count(), 0);

// Planer: Unter jeder Dauer steht die Endzeit, und das Fasten lässt sich auf das Mittagessen legen
await at('2027-01-01T18:48:00'); const knopf = page.locator('.uhr button'), blatt = page.locator('.blatt'), karte = await page.locator('.jetzt').innerText();
assert.match(await knopf.innerText(), /Fasten starten\s+fertig morgen 10:48/); assert.match(karte, /Fängst du jetzt an, bist du morgen um 10:48 fertig\. Mittagessen ist ab 12:00\./);
await knopf.click(); assert.equal(await blatt.locator('.riesig').innerText(), '10:48'); assert.deepEqual((await blatt.getByRole('radiogroup', { name: 'Dauer' }).innerText()).split(/\n+/).filter((x) => /^\d\d:/.test(x)), ['07:48', '08:48', '10:48', '12:48', '14:48']);
await blatt.getByText('Wie lange, und wann bin ich fertig?').click(); assert.equal(await blatt.locator('.riesig').innerText(), '10:48', 'Die Überschrift ist kein Knopf'); await blatt.getByRole('radio', { name: /^Bis zum Mittagessen/ }).click(); assert.equal(await blatt.locator('.riesig').innerText(), '12:00'); assert.match(await blatt.innerText(), /Genau zum Mittagessen/);
await blatt.getByRole('radio', { name: /^Küche zu/ }).click(); assert.match(await blatt.getByRole('radio', { name: /^Bis zum/ }).innerText(), /17 h 30/); await blatt.getByRole('radio', { name: /^Jetzt/ }).click(); await blatt.getByRole('button', { name: 'Fasten starten' }).click();
s = await st(); assert.ok(Math.abs(s.fasts.at(-1).goal - 17.2) < 0.02, String(s.fasts.at(-1).goal)); assert.equal(s.plan.fastGoal, 16); assert.match(await page.locator('.uhr').innerText(), /gefastet\s+fertig morgen um 12:00/);
await at('2027-01-02T11:30:00'); assert.match(await page.locator('.uhr').innerText(), /fertig um 12:00/); await btn('Beenden').click(); assert.match(await blatt.innerText(), /Fertig heute um 12:00, noch 30 Min\. Genau zum Mittagessen/);
await blatt.getByRole('radio', { name: /^16 h/ }).click(); s = await st(); assert.equal(s.fasts.at(-1).goal, 16); assert.match(await blatt.innerText(), /Fertig seit 10:48/); await btn('Diesen Lauf verwerfen').click(); assert.match(await page.locator('.uhr').innerText(), /bis Essen ab 12:00/);
ok('Planer: Endzeit am Knopf, unter jeder Dauer und genau bis zum Mittagessen');

// Nachrichten von Claude: Sie kommen bei jedem Öffnen, auch wenn der letzte Abgleich erst eine Minute her ist
{
  const files = new Map([['app/stand.json', '{}'], ['claude/post.json', JSON.stringify({ post: [{ id: 'p1', at: '2027-01-01T11:00:00+01:00', text: 'Probe mit Änderung', patch: { plan: { dinner: '17:45' } } }, { id: 'p2', at: '2027-01-01T11:00:00+01:00', text: 'Probe ohne Änderung' }] })]]); let puts = 0, gets = 0;
  await page.route('https://api.github.com/**', async (r) => {
    const p = new URL(r.request().url()).pathname.replace('/repos/a/b', '').replace('/contents/', ''), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    if (r.request().method() === 'PUT') { puts++; files.set(p, Buffer.from(JSON.parse(r.request().postData()).content, 'base64').toString()); return r.fulfill({ status: 200, headers: h, json: { content: { sha: 's' + puts } } }); }
    if (p === '') return r.fulfill({ status: 200, headers: h, json: { private: true } });
    gets++; return files.has(p) ? r.fulfill({ status: 200, headers: h, json: { content: Buffer.from(files.get(p)).toString('base64'), encoding: 'base64', sha: 's0' } }) : r.fulfill({ status: 404, headers: h, json: {} });
  });
  const mit = (x) => page.evaluate((min) => { for (const k of ['stand-a.json', 'stand-b.json']) { const d = JSON.parse(localStorage.getItem(k) ?? 'null'); if (d) { d.state.sync = { repo: 'a/b', token: 'x', seen: d.state.sync?.seen ?? [], took: d.state.sync?.took, last: new Date(Date.now() - min * 6e4).toISOString() }; localStorage.setItem(k, JSON.stringify(d)); } } }, x);
  await page.waitForTimeout(450); await mit(1); await at('2027-01-01T11:20:00');
  const karten = page.getByRole('region', { name: 'Nachricht von Claude' }); await karten.first().waitFor({ timeout: 4000 }); assert.equal(await karten.count(), 2); assert.equal(puts, 0);
  await karten.first().getByRole('button', { name: 'Übernehmen' }).click(); await karten.first().getByRole('button', { name: 'Gelesen' }).click(); s = await st();
  assert.equal(s.plan.dinner, '17:45'); assert.deepEqual(s.sync.seen, ['p1', 'p2']); assert.deepEqual(s.sync.took, ['p1']); assert.equal(await karten.count(), 0);
  await mit(1); await at('2027-01-01T11:21:00'); await page.waitForTimeout(500); assert.equal(await karten.count(), 0);
  await mit(31); await at('2027-01-01T11:52:00'); await page.waitForTimeout(900); assert.equal(puts, 1); const abgelegt = JSON.parse(files.get('app/stand.json')); assert.deepEqual(abgelegt.post, { gelesen: ['p1', 'p2'], uebernommen: ['p1'] }); assert.ok(!files.get('app/stand.json').includes('"token"'));
  await page.evaluate(() => { for (const k of ['stand-a.json', 'stand-b.json']) { const d = JSON.parse(localStorage.getItem(k) ?? 'null'); if (d) { d.state.sync = { repo: '', seen: [] }; localStorage.setItem(k, JSON.stringify(d)); } } }); await page.unroute('https://api.github.com/**'); await at('2027-01-01T12:00:00');
  ok(`Nachrichten kommen bei jedem Öffnen (${gets} Abfragen), Übernehmen und Gelesen werden zurückgemeldet`);
}

// Kleine und breite Bildschirme, große Schrift
for (const [w, h] of [[360, 640], [430, 932], [820, 1180]]) { await page.setViewportSize({ width: w, height: h }); for (const t of ['Heute', 'Gewicht', 'Essen', 'Schlaf', 'Mehr']) { await page.getByRole('navigation').getByRole('button', { name: t }).click(); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${t} läuft bei ${w} über`); } }
ok('Nichts läuft seitlich über, von 360 bis 820 Pixel');

// Randloses Bild wie auf neuen Handys: oben 44 Pixel Statusleiste, unten 24 Pixel Gestenleiste
await page.setViewportSize({ width: 412, height: 892 }); await (await ctx.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 44, topMax: 44, bottom: 24, bottomMax: 24 } });
for (const t of ['Heute', 'Gewicht', 'Essen', 'Schlaf', 'Mehr']) {
  await page.getByRole('navigation').getByRole('button', { name: t }).click(); await page.waitForTimeout(80);
  const r = await page.evaluate(async () => {
    const wait = (ms) => new Promise((f) => setTimeout(f, ms)), first = Math.min(...[...document.querySelectorAll('main h1, main .uhr, main .kopf button')].map((x) => x.getBoundingClientRect().top)), nav = [...document.querySelectorAll('nav button')].map((x) => x.getBoundingClientRect().bottom), off = getComputedStyle(document.querySelector('.leiste')).opacity;
    scrollTo(0, 200); await wait(260); const l = document.querySelector('.leiste'), on = scrollY > 6 ? getComputedStyle(l).opacity : '1', h = l.offsetHeight; scrollTo(0, 0); await wait(60);
    return { first, nav: Math.max(...nav), off, on, h };
  });
  assert.ok(r.first >= 44, `${t}: beginnt bei ${r.first} unter der Statusleiste`); assert.ok(r.nav <= 892 - 24, `${t}: Leiste unten bis ${r.nav}`); assert.deepEqual([r.off, r.on, r.h], ['0', '1', 44], t);
}
ok('Randlos: nichts unter Statusleiste und Gestenleiste, beim Scrollen liegt eine Fläche dahinter');
assert.deepEqual(errors, []); ok('Keine Fehler in der Konsole');
await browser.close(); await server.close(); process.exit(0);
