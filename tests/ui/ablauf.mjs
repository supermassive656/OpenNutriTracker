// Ein ganzer Tag als neuer Nutzer, durchgeklickt im fertigen Build: node tests/ui/ablauf.mjs
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { probepaket } from './probepaket.mjs';
const server = await preview({ preview: { port: 5198 }, logLevel: 'error' });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--lang=de-DE', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], env: { ...process.env, LANGUAGE: 'de' } });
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
assert.equal(await step(), 'Füße auf den Boden.'); ok('Einrichtung aus eingefügtem Text');
await btn('Ich bin auf').click(); assert.equal(await step(), 'Rollo hoch.'); await btn('Gemacht').click(); assert.equal(await step(), 'Auf die Waage.'); assert.match(await page.locator('.siege').innerText(), /auf 10:20[\s\S]*Licht/); ok('Aufgestanden, der kleinste Schritt zuerst');
await btn('Wiegen').click(); const fertig = page.getByRole('button', { name: 'Fertig', exact: true }); await fertig.waitFor({ timeout: 15000 }); await fertig.click();
let s = await st(); assert.equal(s.weights.length, 2); assert.equal(s.profile.restart, false); assert.equal(s.profile.startKg, s.weights[1].kg); assert.equal(s.profile.startDay, '2026-12-30'); ok(`Gewogen: ${s.weights[1].kg} kg, das ist der neue Start`);
assert.equal(await step(), 'Fenster auf, davorstellen.'); assert.match(await page.locator('.jetzt').innerText(), /Wenn du magst: 2 Minuten/); await btn('Reicht').click(); s = await st(); assert.deepEqual([s.spur['2026-12-30'].s.licht.n, s.spur['2026-12-30'].s.licht.r, s.spur['2026-12-30'].s.waage.n], [0, 'reicht', 0]); assert.equal(await page.locator('.siege > span:not(.nur-vor)').count(), 3); ok(`Mehr nur, wenn man mag. Danach: ${await step()}`);

await at('2026-12-30T12:20:00'); assert.equal(await step(), 'Mittagessen'); await page.locator('.jetzt').getByRole('button', { name: 'Eintragen' }).click(); await btn(/^Teller warm/).click();
s = await st(); assert.equal(s.meals.length, 1); assert.equal(s.meals[0].kcal, undefined); ok('Mittagessen mit einem Tipp, ohne Kalorien');
await at('2026-12-30T15:30:00'); assert.equal(await step(), 'Snack'); await btn('Heute nicht').click(); assert.notEqual(await step(), 'Snack'); await btn('Zurück').click(); assert.equal(await step(), 'Snack'); ok('„Heute nicht“ und zurückgenommen');
await at('2026-12-30T18:10:00'); assert.equal(await step(), 'Abendessen'); await page.locator('.jetzt').getByRole('button', { name: 'Eintragen' }).click(); await btn(/^Brot belegt/).click();
assert.equal(await step(), 'Fasten starten'); await page.locator('.jetzt').getByRole('button', { name: 'Start', exact: true }).click(); s = await st(); assert.equal(s.fasts.length, 1); assert.equal(s.fasts[0].start, s.meals[1].t); assert.equal(await page.locator('.blatt .fahrt canvas').count(), 2); ok('Fasten läuft ab der letzten Mahlzeit, das Bild dazu geht auf');
await at('2026-12-30T18:40:00'); await page.getByRole('navigation').getByRole('button', { name: 'Essen' }).click(); await btn('Eintragen').click(); await btn(/^Kleine Süß/).click(); s = await st(); assert.equal(s.fasts.length, 1); assert.equal(s.fasts[0].start, s.meals[2].t); ok('Nachtisch innerhalb einer Stunde: Beginn rückt nach');
await at('2026-12-30T23:50:00'); assert.match(await step(), /^Noch 25 Min/); await btn('Kopf leeren').click(); await page.locator('textarea').fill('Steuer nicht vergessen'); await btn('Speichern').click(); s = await st(); assert.equal(s.notes[0].text, 'Steuer nicht vergessen'); ok('Kopf geleert');
await at('2026-12-31T00:20:00'); assert.equal(await step(), 'Handy ans Kabel, weg vom Bett.'); assert.match(await page.locator('.jetzt').innerText(), /Der Wecker auf 10:30 wird dabei gestellt/); assert.equal(await page.locator('.fenster').count(), 0); await btn('Gemacht').click(); s = await st(); assert.ok(s.marks['2026-12-30'].off); assert.equal(await step(), 'Bildschirm aus.'); ok('Nacht: eine Bewegung, dann ist Ruhe');
await at('2026-12-31T10:28:00'); assert.equal(await step(), 'Füße auf den Boden.'); await btn('Ich bin auf').click(); s = await st(); assert.equal(s.sleep.length, 1); assert.ok(Math.abs(s.sleep[0].min - 593) < 3, String(s.sleep[0].min)); ok(`Schlaf aus zwei Tipps: ${s.sleep[0].min} Minuten`);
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
await at('2027-01-02T11:30:00'); assert.match(await page.locator('.uhr').innerText(), /fertig um 12:00/); await btn('Beenden').click(); assert.match(await blatt.innerText(), /Fertig heute um 12:00\s+Noch 30 Min\. Genau zum Mittagessen/);
await blatt.getByRole('radio', { name: /^16 h/ }).click(); s = await st(); assert.equal(s.fasts.at(-1).goal, 16); assert.match(await blatt.innerText(), /Fertig seit 10:48/); await btn('Diesen Lauf verwerfen').click(); assert.match(await page.locator('.uhr').innerText(), /bis Essen ab 12:00/);
ok('Planer: Endzeit am Knopf, unter jeder Dauer und genau bis zum Mittagessen');

// Die Überfahrt: Streifen auf "Heute" mit Zeitraffer, durch die Stunden ziehen, Dinge antippen, ganze Fahrt, Quellen
await at('2027-01-02T18:40:00'); await knopf.click(); await blatt.getByRole('button', { name: 'Fasten starten' }).click(); assert.match(await blatt.innerText(), /Am Kai\s+Das Essen treibt dich an/); await page.keyboard.press('Escape');
await at('2027-01-03T00:10:00'); const streifen = page.locator('.streifen'); await streifen.getByText('Seegang').waitFor(); assert.equal(await page.evaluate(() => localStorage.getItem('fahrt-blick')), null, 'Ohne Bewegung kein Zeitraffer');
await page.emulateMedia({ reducedMotion: 'no-preference' }); await at('2027-01-03T00:10:00'); await page.evaluate(() => scrollTo(0, 900)); await streifen.getByText('Ab jetzt: Ruhige Energie').waitFor({ timeout: 9000 }); await streifen.getByText('Seegang').waitFor({ timeout: 9000 }); await streifen.click();
assert.match(await blatt.innerText(), /Seegang\s+Hunger kommt in Wellen\. Auch diese geht wieder\./);
await page.waitForTimeout(450); // das Blatt fährt noch hoch
{
  const bild = blatt.locator('.fahrt'), r = await bild.boundingBox(), stunde = bild.locator('.stunde'), x = (h) => r.x + 30 + ((r.width - 60) * h) / 16.05, m = await bild.locator('.vorn').evaluate((c) => ({ w: c.width, k: c.getBoundingClientRect().width / c.width })), ort = (u, v) => [r.x + (m.w / 2 - 50 + u) * m.k, r.y + (77 + v) * m.k];
  assert.equal(await stunde.count(), 0, 'Ohne Finger steht keine Zahl im Bild'); await page.mouse.move(x(6), r.y + r.height - 24); await page.mouse.down(); await page.mouse.move(x(14), r.y + r.height - 22, { steps: 8 }); assert.match(await blatt.innerText(), /1[34] h[\s\S]*Fett treibt dich an/); await page.mouse.up(); await stunde.waitFor({ state: 'detached', timeout: 9000 }); assert.match(await blatt.innerText(), /Seegang/);
  await page.mouse.move(r.x + 120, r.y + 60); await page.mouse.down(); await page.mouse.move(r.x + 300, r.y + 64, { steps: 8 }); assert.match(await stunde.innerText(), /^1[2-6] h/); await page.mouse.up(); await stunde.waitFor({ state: 'detached', timeout: 9000 });
  await page.mouse.click(...ort(70, 5)); assert.match(await blatt.innerText(), /Die Ladung\s+Dein Fett\. Ein Block sind grob 5 Gramm/); await page.mouse.click(...ort(70, 5)); assert.doesNotMatch(await blatt.innerText(), /Die Ladung/); await page.mouse.click(...ort(87, -33)); await page.mouse.click(...ort(40, 4)); assert.match(await blatt.innerText(), /Der Tank\s+Zucker in der Leber, noch etwa 95 %/);
  // Die Laternen in Worten: dieselbe Reihenfolge wie am Seil, Antippen erklärt, die letzte geht nie ganz an
  const lampen = () => blatt.locator('.lampen button').evaluateAll((l) => l.map((b) => b.getAttribute('aria-label'))); assert.deepEqual(await lampen(), ['Ruhige Energie, an', 'Reserven offen, aus', 'Klarer Kopf, aus', 'Zellpflege, flackert']);
  await btn('Zellpflege, flackert').click(); assert.match(await blatt.innerText(), /hat beim Menschen noch niemand gemessen/); assert.equal(await btn('Zellpflege, flackert').getAttribute('aria-pressed'), 'true'); await btn('Zellpflege, flackert').click(); assert.match(await blatt.innerText(), /Seegang\s+Hunger kommt in Wellen/);
  await bild.locator('input').focus(); await page.keyboard.press('End'); assert.match(await blatt.innerText(), /Angelegt\s+Der Tisch ist gedeckt/); assert.deepEqual((await lampen()).slice(0, 3), ['Ruhige Energie, an', 'Reserven offen, an', 'Klarer Kopf, an']); await stunde.waitFor({ state: 'detached', timeout: 9000 });
  await btn('Ganze Fahrt ansehen').click(); await stunde.waitFor(); await page.waitForTimeout(1200); assert.match(await stunde.innerText(), /^(\d+ Min|[1-4] h)/); await page.waitForTimeout(3000); assert.match(await stunde.innerText(), /^[3-9] h/);
}
await blatt.getByRole('button', { name: 'Was ist belegt?' }).click(); const liste = await page.locator('.stadien li').allInnerTexts(); assert.equal(liste.length, 7); assert.match(liste[2], /Zwölf Männer/); assert.match(liste[6], /Beim Menschen offen/); await blatt.getByRole('button', { name: 'Zurück' }).click(); await btn('Diesen Lauf verwerfen').click(); assert.equal(await streifen.count(), 0);
await page.emulateMedia({ reducedMotion: 'reduce' }); ok('Überfahrt: Zeitraffer seit dem letzten Blick, Ziehen, Antippen, ganze Fahrt, Quellen');

// Muster: mit wenigen Tagen ehrlich leer, mit 16 Wochen findet und zeigt die Seite etwas
await page.getByRole('navigation').getByRole('button', { name: 'Mehr' }).click(); await btn(/^Muster/).click(); assert.match(await blatt.innerText(), /Ab 20 Tagen sucht die App/); assert.equal(await page.locator('.fund').count(), 0); await page.keyboard.press('Escape');
{
  const alt = await st(), lang = structuredClone(alt); lang.sleep = []; lang.steps = {}; let z = 11; const u = () => (z = (z * 16807) % 2147483647) / 2147483647 - 0.5;
  for (let i = 1; i <= 112; i++) { const d = new Date(2027, 0, 3 - i), spaet = u() * 200, frei = d.getDay() % 6 === 0 ? 80 : 0; lang.sleep.push({ bed: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 1, Math.round(spaet)).toISOString(), wake: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 7, Math.round(30 + frei + u() * 30)).toISOString(), min: Math.round(390 - spaet * 0.8 + u() * 60), src: 'garmin' }); lang.steps[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`] = Math.round(9000 + u() * 5000); }
  const setzen = (x) => page.evaluate((v) => { const a = JSON.parse(localStorage.getItem('stand-a.json') ?? '{"n":0}'), b = JSON.parse(localStorage.getItem('stand-b.json') ?? '{"n":0}'); localStorage.setItem('stand-a.json', JSON.stringify({ n: Math.max(a.n, b.n) + 1, at: '', state: v })); }, x);
  await page.waitForTimeout(450); await setzen(lang); await at('2027-01-03T12:00:00'); const karte2 = page.locator('section', { hasText: /Muster/ }).last(); await karte2.getByRole('button', { name: 'Ansehen' }).click();
  const funde = await page.locator('.fund b').allInnerTexts(); assert.ok(funde.includes('Je später du einschläfst, desto kürzer schläfst du.'), funde.join(' | ')); assert.ok(funde.some((f) => /^Am Wochenende wachst du 1 h \d\d später auf\.$/.test(f)), funde.join(' | '));
  assert.equal(await page.locator('.fund .diagramm').count(), 1); const punkt = page.locator('.fund .diagramm circle').nth(30), pb = await punkt.boundingBox(); await page.mouse.click(pb.x + pb.width / 2, pb.y + pb.height / 2); assert.match(await page.locator('.fund .lesezeile').innerText(), /^(Mo|Di|Mi|Do|Fr|Sa|So) \d+\. .*, Einschlafzeit \d\d:\d\d, Schlafdauer \d h/);
  const wahl = blatt.locator('select'); await wahl.nth(0).selectOption('steps'); await wahl.nth(1).selectOption('sleep'); assert.match(await blatt.innerText(), /Kein Zusammenhang zu sehen, bei \d+ Tagen\./); await wahl.nth(1).selectOption('wochentag'); assert.equal(await blatt.getByRole('img', { name: 'Schritte je Wochentag' }).count(), 1); await wahl.nth(1).selectOption('datum'); assert.equal(await blatt.getByRole('img', { name: /^Schritte über/ }).count(), 1);
  await btn('Chart merken').click(); s = await st(); assert.deepEqual(s.muster.charts, [{ y: 'steps', x: 'datum', lag: 0 }]); assert.ok(s.muster.seen.includes('bed-sleep-0'));
  await page.locator('.inhalt').evaluate((e) => { e.scrollTop = 0; }); const kb = await page.locator('.karte').boundingBox(); await page.mouse.click(kb.x + kb.width * 0.62, kb.y + 45); await page.waitForTimeout(100); assert.match(await blatt.innerText(), /Nur Schritte\. Alles zeigen/); assert.ok(!(await page.locator('.fund b').allInnerTexts()).some((f) => /wachst/.test(f)));
  await page.keyboard.press('Escape'); await at('2027-01-03T12:05:00'); await page.waitForTimeout(1500); assert.equal(await page.getByRole('button', { name: 'Ansehen', exact: true }).count(), 0); await page.waitForTimeout(300); await setzen(alt); await at('2027-01-03T12:06:00');
}
ok('Muster: gefunden, mit Bild belegt, eigene Charts gebaut und gemerkt, Karte filtert');

// Kurs: Aus späten Nächten wird "Früher schlafen". Karte, Schritte, Blatt, freier Tag, eigene Wahl, Nutzung abschalten
{
  const alt = await st(), x = structuredClone(alt), setzen = (v) => page.evaluate((q) => { const a = JSON.parse(localStorage.getItem('stand-a.json') ?? '{"n":0}'), b = JSON.parse(localStorage.getItem('stand-b.json') ?? '{"n":0}'); localStorage.setItem('stand-a.json', JSON.stringify({ n: Math.max(a.n, b.n) + 1, at: '', state: q })); }, v);
  delete x.kurs; Object.assign(x, { spur: {}, marks: {}, fasts: [], meals: [], steps: {}, modules: { ...x.modules, essen: 'zeit' }, weights: [{ t: '2027-01-19T10:00:00Z', kg: 93, src: 'waage' }], sleep: [16, 17, 18, 19, 20].map((d) => ({ bed: `2027-01-${d}T03:${20 + (d % 3) * 10}:00+01:00`, wake: `2027-01-${d}T11:${10 + (d % 3) * 5}:00+01:00`, min: 465, src: 'garmin' })) });
  await page.waitForTimeout(450); await setzen(x); await at('2027-01-20T11:30:00'); const kk = page.getByRole('region', { name: 'Neuer Kurs' }); await kk.waitFor();
  assert.match(await kk.innerText(), /Dein Kurs: Früher schlafen\s+Du schläfst lang genug, meist 7 h 45\. Aber erst ab etwa 03:\d0\.\s+Es zählt nur der Morgen: auf bis 11:15, dann Rollo hoch\./); assert.equal(await page.locator('.kurszeile').count(), 0); await kk.getByRole('button', { name: 'Alles klar' }).click(); assert.equal(await kk.count(), 0);
  const zeile = page.locator('.kurszeile'); assert.match(await zeile.innerText(), /Früher schlafen\s+eingeschlafen 03:\d0/); assert.doesNotMatch(await page.locator('.band').innerText(), /Snack|Abendessen/);
  assert.equal(await step(), 'Füße auf den Boden.'); await btn('Ich bin auf').click(); assert.equal(await step(), 'Rollo hoch.'); await btn('Gemacht').click(); assert.equal(await step(), 'Auf die Waage.'); await btn('Heute nicht').click(); assert.equal(await step(), 'Fenster auf, davorstellen.'); await btn('Gemacht').click(); assert.notEqual(await step(), 'Schuhe an, raus.');
  s = await st(); assert.deepEqual([s.spur['2027-01-20'].s.licht.n, s.spur['2027-01-20'].s.waage.r, s.kurs.id, s.kurs.hebel, s.plan.wake.now, s.plan.wake.goal], [1, 'nein', 'rhythmus', 'morgen', '11:15', '07:30']); assert.ok(s.spur['2027-01-20'].auf.length && s.spur['2027-01-20'].wo.heute);
  await zeile.click(); assert.match(await blatt.innerText(), /Früher schlafen[\s\S]*Was zählt[\s\S]*Licht\s+heute gemacht[\s\S]*Was ruht\s+Essen eintragen/); await btn('Was ist belegt?').click(); assert.equal(await page.locator('.stadien li').count(), 4); await blatt.getByRole('button', { name: 'Zurück' }).click();
  const frei = blatt.getByRole('switch', { name: /^Heute zählt nicht/ }); await frei.click(); await page.keyboard.press('Escape'); assert.equal(await step(), 'Heute zählt nicht.'); await zeile.click(); await frei.click(); assert.notEqual(await page.locator('.jetzt h2').innerText(), 'Heute zählt nicht.');
  await btn('Anderen Kurs wählen').click(); await blatt.getByRole('radio', { name: 'Mehr gehen' }).click(); assert.match(await blatt.innerText(), /^Mehr gehen[\s\S]*selbst gewählt/); await blatt.getByRole('button', { name: 'Gemacht' }).click(); assert.match(await blatt.innerText(), /Gehen\s+heute gemacht/); await btn('App entscheiden lassen').click(); assert.match(await blatt.innerText(), /^Früher schlafen/); assert.doesNotMatch(await blatt.innerText(), /selbst gewählt/);
  const nz = blatt.getByRole('switch', { name: /^Nutzung mitschreiben/ }); await nz.click(); await page.keyboard.press('Escape'); await at('2027-01-20T13:40:00'); await page.getByRole('navigation').getByRole('button', { name: 'Schlaf' }).click(); s = await st(); assert.equal(s.nutzung, false); assert.ok(!s.spur['2027-01-20'].wo.schlaf); assert.ok(!s.spur['2027-01-20'].auf.includes(520));
  // Mit den Nächten vom Winter davor zeigt das Blatt, wie es damals weiterging
  const j = structuredClone(x), t0 = Date.UTC(2025, 9, 1, 22), tage = Math.round((Date.UTC(2027, 0, 14, 22) - t0) / 864e5); j.sleep = [...Array.from({ length: tage }, (_, i) => { const d = new Date(t0 + i * 864e5), spaet = d.getUTCMonth() === 11 || d.getUTCMonth() === 0 || (d.getUTCMonth() === 1 && d.getUTCDate() < 15) ? 320 : 45, bed = d.getTime() + (spaet + ((i * 37) % 31)) * 6e4; return { bed: new Date(bed).toISOString(), wake: new Date(bed + 465 * 6e4).toISOString(), min: 450, src: 'garmin' }; }), ...x.sleep];
  await page.waitForTimeout(450); await setzen(j); await at('2027-01-20T11:30:00'); await kk.waitFor(); await kk.getByRole('button', { name: 'Alles klar' }).click(); await zeile.click(); assert.match(await blatt.innerText(), /Wie es damals weiterging\s+Das hattest du schon: vor einem Jahr 04:\d\d, (vier|fünf) Wochen später 00:\d\d\./);
  const jahre = blatt.getByRole('img', { name: /Jahre davor$/ }); await jahre.scrollIntoViewIfNeeded(); const jb = await jahre.boundingBox(); await page.mouse.click(jb.x + jb.width * 0.8, jb.y + jb.height / 2); assert.match(await blatt.innerText(), /Um den \d+\. (Feb|März|Apr)\w*\.?: vor einem Jahr \d\d:\d\d/); await page.keyboard.press('Escape');
  await setzen(alt); await at('2027-01-03T12:06:00');
}
ok('Kurs: aus den Nächten erkannt, kleinster Schritt zuerst, freier Tag, eigene Wahl, Nutzung abschaltbar, die Jahre davor');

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
  const lauf = (an) => page.evaluate((x) => { for (const k of ['stand-a.json', 'stand-b.json']) { const d = JSON.parse(localStorage.getItem(k) ?? 'null'); if (d) { d.state.fasts = d.state.fasts.filter((f) => f.start !== '2026-12-31T19:20:00.000Z'); if (x) d.state.fasts.push({ start: '2026-12-31T19:20:00.000Z', goal: 16 }); localStorage.setItem(k, JSON.stringify(d)); } } }, an);
  await page.waitForTimeout(450); await mit(1); await lauf(true); await at('2027-01-01T11:20:00');
  const karten = page.getByRole('region', { name: 'Nachricht von Claude' }); await karten.first().waitFor({ timeout: 4000 }); assert.equal(await karten.count(), 2); assert.equal(puts, 0);
  { const w = await page.evaluate(() => { const k = document.querySelector('[aria-label="Nachricht von Claude"]').getBoundingClientRect(), b = document.querySelector('.streifen')?.getBoundingClientRect(); return { karte: k.top, boot: b?.top, hoch: innerHeight }; }); assert.ok(w.boot != null && w.karte < w.boot, `Eine Nachricht gehört über das Boot, damit man sie ohne Scrollen sieht: ${JSON.stringify(w)}`); }
  await karten.first().getByRole('button', { name: 'Übernehmen' }).click(); await karten.first().getByRole('button', { name: 'Gelesen' }).click(); s = await st();
  assert.equal(s.plan.dinner, '17:45'); assert.deepEqual(s.sync.seen, ['p1', 'p2']); assert.deepEqual(s.sync.took, ['p1']); assert.equal(await karten.count(), 0);
  await page.waitForTimeout(450); await mit(1); await lauf(false); await at('2027-01-01T11:21:00'); await page.waitForTimeout(500); assert.equal(await karten.count(), 0);
  await mit(31); await at('2027-01-01T11:52:00'); await page.waitForTimeout(900); assert.equal(puts, 1); const abgelegt = JSON.parse(files.get('app/stand.json')); assert.deepEqual(abgelegt.post, { gelesen: ['p1', 'p2'], uebernommen: ['p1'] }); assert.ok(!files.get('app/stand.json').includes('"token"'));
  await page.evaluate(() => { for (const k of ['stand-a.json', 'stand-b.json']) { const d = JSON.parse(localStorage.getItem(k) ?? 'null'); if (d) { d.state.sync = { repo: '', seen: [] }; localStorage.setItem(k, JSON.stringify(d)); } } }); await page.unroute('https://api.github.com/**'); await at('2027-01-01T12:00:00');
  ok(`Nachrichten kommen bei jedem Öffnen (${gets} Abfragen), Übernehmen und Gelesen werden zurückgemeldet`);
}

// Das Haus als Foto: Bilder da -> Foto, Bild kaputt -> gezeichnetes Haus
{
  const paket = await probepaket(page); if (process.env.PROBEBILDER) { mkdirSync(process.env.PROBEBILDER, { recursive: true }); for (const [n, d] of Object.entries(paket)) writeFileSync(`${process.env.PROBEBILDER}/${n}`, Buffer.from(d, 'base64')); }
  const foto = async (kaputt) => {
    const p = await ctx.newPage(), typ = { json: 'application/json', jpg: 'image/jpeg', png: 'image/png' }; if (!kaputt) p.on('pageerror', (e) => errors.push(e.message));
    await p.route((u) => u.pathname === '/', async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, body: (await x.text()).replace('<head>', '<head><meta name="bilder" content="/bilder/">') }); });
    await p.route('**/bilder/*', (r) => { const n = new URL(r.request().url()).pathname.split('/').pop(); return kaputt && n.endsWith('.jpg') ? r.fulfill({ status: 404 }) : r.fulfill({ body: Buffer.from(paket[n], 'base64'), contentType: typ[n.split('.').pop()] }); });
    await p.goto(`http://localhost:5198/?t=${encodeURIComponent('2027-01-01T21:00:00+01:00')}`); return p;
  };
  const farben = async (p, loc) => p.evaluate(async (b) => { const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${b}`)).blob()), c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); const d = c.getImageData(0, 0, i.width, i.height).data; let warm = 0, dunkel = 0; const s = new Set(); for (let k = 0; k < d.length; k += 16) { s.add((d[k] >> 3 << 10) | (d[k + 1] >> 3 << 5) | (d[k + 2] >> 3)); if (d[k] > 150 && d[k] > d[k + 2] * 1.5) warm++; if (d[k] + d[k + 1] + d[k + 2] < 150) dunkel++; } return { n: s.size, warm, dunkel: dunkel / (d.length / 16) }; }, (await loc.screenshot()).toString('base64'));
  let p = await foto(false); await p.locator('.foto.da').waitFor({ timeout: 20000 }); await p.waitForTimeout(700); assert.equal(await p.locator('.szene').count(), 0); const nacht = await farben(p, p.locator('.foto')); assert.ok(nacht.n > 60 && nacht.dunkel > 0.5, JSON.stringify(nacht));
  await p.locator('.haus-knopf').click(); const bl = p.locator('.blatt'); await bl.locator('.foto.da').waitFor({ timeout: 20000 }); await p.waitForTimeout(400); assert.match(await bl.innerText(), /von \d+ Fenstern\s+Jedes ist 100 Gramm im Trend/); assert.match(await bl.innerText(), /Warum es heute so aussieht/);
  const vor = await farben(p, bl.locator('.foto')); await bl.getByRole('button', { name: 'So sieht es am Ziel aus' }).click(); await p.waitForTimeout(500); const ziel = await farben(p, bl.locator('.foto')); assert.ok(ziel.warm > vor.warm + 300, `${vor.warm} -> ${ziel.warm}`);
  await bl.locator('.regler').focus(); await p.keyboard.press('Home'); await bl.locator('.regler').evaluate((e) => { e.value = '750'; e.dispatchEvent(new Event('input', { bubbles: true })); }); await p.waitForTimeout(400); assert.equal(await bl.locator('.bildprobe .zahl').innerText(), '12:30'); assert.ok((await farben(p, bl.locator('.foto'))).dunkel < 0.4);
  for (const w of ['Nebel', 'Regen', 'Schnee', 'Klar']) await bl.getByRole('radio', { name: w }).click(); await bl.getByRole('radio', { name: 'Sommer' }).click(); assert.match(await bl.locator('.bildprobe .zahl').innerText(), /18\. Jul/); assert.equal(await bl.getByRole('radio', { name: 'Schnee' }).count(), 0); await bl.getByRole('button', { name: 'Anderer Tag' }).click(); assert.match(await bl.locator('.bildprobe .zahl').innerText(), /19\. Jul/); await bl.getByRole('button', { name: 'Jetzt', exact: true }).click(); await p.keyboard.press('Escape');
  await p.getByRole('navigation').getByRole('button', { name: 'Gewicht' }).click(); assert.match(await p.locator('main').innerText(), /von \d+ Fenstern/); await p.close();
  p = await foto(true); await p.locator('.szene').waitFor({ timeout: 20000 }); assert.equal(await p.locator('.foto').count(), 0); await p.close(); ok('Foto: Nacht, Ziel, Uhrzeit und Wetter; fehlt ein Bild, bleibt das gezeichnete Haus');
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
