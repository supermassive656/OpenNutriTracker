// Bilder von allen Seiten zu verschiedenen Tageszeiten: node tests/ui/shots.mjs <Ordner> [Filter]
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import fs from 'node:fs';
const [dir = 'out/shots', only = '', stateFile = ''] = process.argv.slice(2);
fs.mkdirSync(dir, { recursive: true });
const server = await createServer({ server: { port: 5199 }, logLevel: 'error' });
await server.listen();
const { demo } = await server.ssrLoadModule('/tests/ui/demo.ts');
const { default: list } = await import('./views.mjs');
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--lang=de-DE'], env: { ...process.env, LANGUAGE: 'de', LANG: 'de_DE.UTF-8' } });
for (const v of list.filter((x) => x.name.includes(only))) {
  const at = new Date(v.at), page = await browser.newPage({ viewport: { width: v.w ?? 412, height: v.h ?? 892 }, deviceScaleFactor: 2, reducedMotion: 'reduce', locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const s = v.empty ? null : stateFile ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : demo(at, v.demo);
  if (s && v.patch) v.patch(s, at);
  page.on('pageerror', (e) => console.log(v.name, 'FEHLER', e.message)); page.on('console', (m) => { if (m.type() === 'error') console.log(v.name, 'console', m.text()); });
  await page.addInitScript(([k, val]) => { if (val && !localStorage.getItem(k)) localStorage.setItem(k, val); }, ['stand-a.json', s && JSON.stringify({ n: 1, at: at.toISOString(), state: s })]);
  await page.goto(`http://localhost:5199/?t=${encodeURIComponent(v.at)}`);
  await page.waitForSelector('nav, .start');
  await page.evaluate(() => document.fonts.ready);
  if (v.go) await v.go(page);
  await page.waitForTimeout(250);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1); if (wide) console.log(v.name, 'LÄUFT SEITLICH ÜBER');
  await page.screenshot({ path: `${dir}/${v.name}.png`, fullPage: !!v.full });
  await page.close();
}
await browser.close(); await server.close();
