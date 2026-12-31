import { render } from 'preact';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import './ui/app.css';
import { AppView } from './ui/app';
import { importAny, open, pause, resume, say, schritt, setClock, sheet, start, state, tab, tick } from './app/store';
import { appReady, applyUpdate } from './native/updates';
import { Geraet, msg, native } from './native/env';
import { onTapped } from './native/notify';

const q = new URLSearchParams(location.search);
if (q.get('t')) setClock(q.get('t')!); // nur für Vorschau und Tests

appReady();
const ready = applyUpdate().then((reloading) => (reloading ? new Promise<void>(() => {}) : start())).then(() => {
  render(<AppView />, document.getElementById('app')!);
  setInterval(() => { if (!document.hidden) tick(); }, 1000); // im Hintergrund ruht alles
  if (state.value.ready) resume();
});

if (native) {
  void App.addListener('resume', resume);
  void App.addListener('pause', pause);
  void App.addListener('backButton', () => {
    if (sheet.value) sheet.value = null;
    else if (tab.value !== 'heute') tab.value = 'heute';
    else void App.minimizeApp();
  });
  // "Öffnen mit": Einrichtung oder FDDB-Export aus dem Dateimanager
  const take = async (url: string) => { if (!/^(content|file):/.test(url)) return; try { say(importAny(await (await fetch(Capacitor.convertFileSrc(url))).text())); } catch (e) { say(msg(e)); } };
  void App.addListener('appUrlOpen', (e) => void take(e.url));
  void App.getLaunchUrl().then((r) => { if (r?.url) void take(r.url); });
  // "Teilen": Antworten von Claude werden übernommen, alles andere wird ein Notizentwurf.
  void Geraet.addListener('geteilt', ({ text, datei }) => {
    if (datei || /panelka1:|```json|^\s*\{[\s\S]*\}\s*$/.test(text)) { try { say(importAny(text)); } catch (e) { say(msg(e)); } }
    else if (state.value.ready) open('notiz', { text });
  });
  // Angetippte Mitteilung: gleich das passende Blatt öffnen. "Gemacht" in der Mitteilung zählt sofort.
  onTapped((go, antwort, g) => void ready.then(() => {
    if (!state.value.ready) return; tab.value = 'heute';
    if (go === 'licht') { if (antwort) schritt('licht', antwort, g); if (antwort === 'ja') say('Eingetragen.'); } else if (go === 'waage') open('wiegen'); else if (go === 'fasten') open('fasten'); else if (go !== 'heute') open('essen', { step: go });
  }));
} else document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else resume(); });
