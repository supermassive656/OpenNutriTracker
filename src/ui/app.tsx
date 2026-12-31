import { useEffect, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import { SystemBars, SystemBarsStyle } from '@capacitor/core';
import { sky as himmel, sunElevation } from '../core/sun';
import { benutze, bildlicht, letters, loaded, now, sheet, state, tab, updateInfo } from '../app/store';
import type { SheetName, Tab } from '../app/store';
import { anzeige } from '../core/stimmung';
import { native } from '../native/env';
import { Icon, Meldung } from './kit';
import type { IconName } from './kit';
import { Heute } from './heute';
import { Gewicht } from './gewicht';
import { Essen } from './essen';
import { Schlaf } from './schlaf';
import { Mehr } from './mehr';
import { Start } from './start';
import { EssenBlatt, FastenBlatt, Hand, Notiz, SchlafBlatt, TrainingBlatt, Wiegen, Woche } from './tun';
import { MusterBlatt } from './muster';
import { KursBlatt } from './kurs';
import { BildBlatt } from './blattbild';
import { ClaudeBlatt, Erinnern, Fddb, HealthBlatt, Laden, Module, PlanBlatt, Ueber, Uebungen, WaageBlatt, Wer } from './stellen';

const TABS: [Tab, string, IconName][] = [['heute', 'Heute', 'haus'], ['gewicht', 'Gewicht', 'waage'], ['essen', 'Essen', 'teller'], ['schlaf', 'Schlaf', 'mond'], ['mehr', 'Mehr', 'mehr']];
const PAGES: Record<Tab, ComponentType> = { heute: Heute, gewicht: Gewicht, essen: Essen, schlaf: Schlaf, mehr: Mehr };
const SHEETS: Record<SheetName, ComponentType<{ arg?: unknown }>> = {
  wiegen: Wiegen, hand: Hand, essen: EssenBlatt, fasten: FastenBlatt, notiz: Notiz, training: TrainingBlatt, schlaf: SchlafBlatt, woche: Woche, muster: MusterBlatt,
  plan: PlanBlatt, erinnern: Erinnern, claude: ClaudeBlatt, waage: WaageBlatt, laden: Laden, module: Module, wer: Wer, ueber: Ueber, fddb: Fddb, health: HealthBlatt, uebungen: Uebungen, bild: BildBlatt, kurs: KursBlatt,
};

export const isDark = () => { const t = state.value.theme; return t === 'auto' ? sunElevation(now.value) < -3 : t === 'dunkel'; };

/** Ab WebView 140 reicht die Seite bis unter Statusleiste und Gestenleiste. Davor lässt Android dort einen dunklen Rand. */
const edge = Number(/Chrome\/(\d+)/.exec(navigator.userAgent)?.[1] ?? 0) >= 140;

/** Beim Scrollen liegt hinter Uhrzeit und Akku eine ruhige Fläche statt durchlaufendem Text. */
function Leiste({ color }: { color?: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => { const f = () => setOn(scrollY > 6); f(); addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f); }, []);
  return <div class={`leiste${on ? ' an' : ''}`} style={color ? { background: color } : undefined} aria-hidden="true" />;
}

export function AppView() {
  const dark = isDark(), cur = tab.value, foto = bildlicht.value, sky = foto ? !foto.hell : sunElevation(now.value) <= 1.5, light = cur === 'heute' || !state.value.ready ? sky : dark;
  useEffect(() => { document.documentElement.dataset.thema = dark ? 'dunkel' : 'hell'; document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#162836' : '#f2f5f5'); }, [dark]);
  useEffect(() => { if (native) void SystemBars.setStyle({ style: light || !edge ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => undefined); }, [light]);
  useEffect(() => { scrollTo(0, 0); benutze(cur); }, [cur]);
  if (!loaded.value) return null;
  if (!state.value.ready) return <><Start /><Meldung /></>;
  const m = state.value.modules, show = TABS.filter(([t]) => (t === 'gewicht' ? m.waage : t === 'essen' ? m.essen !== 'aus' : t === 'schlaf' ? m.schlaf : true));
  const Page = PAGES[show.some(([t]) => t === cur) ? cur : 'heute'], sh = sheet.value, Blatt = sh && SHEETS[sh.name];
  return <>
    <main inert={!!sh}><Page /></main>
    <Leiste color={Page !== Heute ? undefined : foto ? anzeige(foto.st.oben) : `rgb(${himmel(now.value).top.map(Math.round).join(' ')})`} />
    <nav class="nav" aria-label="Bereiche" inert={!!sh}>{show.map(([t, l, i]) => <button type="button" key={t} aria-current={t === cur ? 'page' : undefined} class={(t === 'heute' && letters.value.length > 0 && cur !== 'heute') || (t === 'mehr' && updateInfo.value.kind === 'bereit') ? 'punkt' : ''} onClick={() => { if (t === cur) scrollTo({ top: 0, behavior: 'smooth' }); tab.value = t; }}><span><Icon n={i} /></span>{l}</button>)}</nav>
    {Blatt && <Blatt key={sh.name} arg={sh.arg} />}
    <Meldung />
  </>;
}
