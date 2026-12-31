// Die Überfahrt auf "Heute" und im Fasten-Blatt. Hält das Pixelbild am Laufen, spult vom letzten Blick bis jetzt,
// lässt sich mit dem Finger durch die Stunden ziehen und erklärt, was man antippt. Gezeichnet wird in boot.ts.
import { useEffect, useRef, useState } from 'preact/hooks';
import { AN, BELEGE, CAP, LATERNEN, ansage, erklaere, laternen, lauf, mischung, neuAn, seegang } from '../core/fahrt';
import type { Ding } from '../core/fahrt';
import type { State } from '../core/state';
import { silvester } from '../core/silvester';
import { isMorning, sunElevation } from '../core/sun';
import { MIN, clock, dayKey, fmtDur, hm } from '../core/time';
import { wetter } from '../core/wetter';
import { licht, now, state } from '../app/store';
import { Boot } from './boot';
import type { Lage } from './boot';
import { Btn, Sheet } from './kit';
import { go } from './stellen';

const STD = 60 * MIN, still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const zufall = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; return (Math.imul(h, 0x2c1b3c6d) >>> 0) / 4294967296; };
/** Zwischen Bildschirm aus und Aufstehen schläft der Kapitän. */
export function schlaeft(s: Pick<State, 'plan' | 'marks'>, d: Date): boolean {
  const a = hm(s.plan.screensOff), b = hm(s.plan.wake.now), u = d.getHours() * 60 + d.getMinutes(), up = s.marks[dayKey(d)]?.up; if (Number.isNaN(a) || Number.isNaN(b)) return false;
  return (a > b ? u >= a || u < b : u >= a && u < b) && !(up && d.getTime() >= new Date(up).getTime());
}

/** Der letzte Blick auf diese Fahrt. Nur ein Merker für den Zeitraffer, darf jederzeit fehlen. */
const MERKE = 'fahrt-blick';
const letzter = (start: string): number => { try { const x = JSON.parse(localStorage.getItem(MERKE) ?? 'null') as { s: string; h: number } | null; return x?.s === start ? x.h : 0; } catch { return 0; } };
const merke = (start: string, h: number) => { try { localStorage.setItem(MERKE, JSON.stringify({ s: start, h })); } catch { /* dann eben ohne */ } };

interface MeerProps { start: Date; ziel: number; h: number; gross?: boolean; blick?: number | null; pause?: boolean; /** Ganze Fahrt abspielen, zählt hoch */ film?: number; onNeu?: (l: number[]) => void; onSpult?: (h: number | null) => void; greif?: { was: ((x: number, y: number) => Ding | null) | null }; /** Wird gerade erklärt */ ding?: Ding | null }
/** Zwei Leinwände übereinander: hinten Himmel und Land, vorn Boot und Wasser. Beim Scrollen gehen sie verschieden schnell. */
function Meer(p: MeerProps) {
  const box = useRef<HTMLDivElement>(null), akt = useRef(p), stoss = useRef<() => void>(() => undefined); akt.current = p;
  const gross = !!p.gross, BREIT = gross ? 126 : 157, HOCH = gross ? 124 : 63, Y0 = gross ? 77 : 41;
  useEffect(() => {
    const el = box.current!, [c1, c2] = [...el.querySelectorAll('canvas')] as [HTMLCanvasElement, HTMLCanvasElement], x1 = c1.getContext('2d')!, x2 = c2.getContext('2d')!, t0 = performance.now(), ruhig = still(), los = zufall(akt.current.start.toISOString());
    let boot: Boot | null = null, i1: ImageData, i2: ImageData, raf = 0, letzt = 0, sicht = true, ist = akt.current.h, spul: { a: number; b: number; t: number; ms: number; film: boolean } | null = null, film = akt.current.film ?? 0, wx = wetter(state.value, now.value), wAt = now.value, gemerkt = 0, fokus: { d: Ding; k: number } | null = null;
    const masse = () => {
      const d = devicePixelRatio || 1, w = Math.round(el.clientWidth * d); if (!w) return; const u = Math.max(1, Math.floor(w / BREIT)), W = Math.ceil(w / u), H = HOCH + (gross ? 0 : 3); // drei Zeilen Reserve, damit beim Scrollen unten nie eine Fuge aufgeht
      if (!boot || boot.w !== W) { boot = new Boot(W, H, Y0); i1 = new ImageData(boot.hinten, W, H); i2 = new ImageData(boot.vorn, W, H); for (const c of [c1, c2]) { c.width = W; c.height = H; } }
      for (const c of [c1, c2]) { c.style.width = `${(W * u) / d}px`; c.style.height = `${(H * u) / d}px`; } el.style.height = `${(HOCH * u) / d}px`;
      if (akt.current.greif) akt.current.greif.was = (x, y) => boot!.was((x * d) / u, (y * d) / u);
    };
    const lage = (h: number): Lage => {
      const q = akt.current, s = state.value, d = new Date(q.start.getTime() + h * STD), elev = sunElevation(d), L = licht.value; if (now.value !== wAt) { wAt = now.value; wx = wetter(s, wAt); }
      const vor = Math.abs(h - q.h) > 0.75; // Nebel gehört zum Morgen von heute, nicht in die Vorschau
      return { ...lauf(h, q.ziel, seegang(d, h, s.plan.eatFrom)), h, zeit: ruhig ? 40 : 40 + (performance.now() - t0) / 1000, elev, frueh: isMorning(d), mond: Math.min(1, h / q.ziel), wind: wx.wind, nebel: vor ? 0 : wx.nebel, regen: wx.regen, schnee: wx.schnee, wolken: wx.wolken, fenster: L.an / Math.max(1, L.n), schlaf: schlaeft(s, d), los, sommer: d.getMonth() > 5 && d.getMonth() < 9, feuer: elev < -6 ? silvester(d) : 0, ...(fokus ? { fokus } : {}),
        ...(gross ? { route: { strecke: Array.from({ length: 48 }, (_, i) => mischung((i / 47) * q.ziel)), ort: Math.min(1, q.h / q.ziel), blick: Math.abs(h - q.h) > 0.05 ? Math.min(1, h / q.ziel) : null } } : {}) };
    };
    /** Das Angetippte bleibt hell, der Rest tritt weich zurück und kommt danach wieder. */
    const blende = (dt: number) => { const d = akt.current.ding ?? null; if (d && fokus?.d !== d) fokus = { d, k: fokus ? fokus.k * 0.6 : 0 }; if (!fokus) return; fokus.k = Math.max(0, Math.min(1, fokus.k + (d ? dt : -dt) * 4)); if (!d && fokus.k <= 0) fokus = null; };
    const zeichne = () => { if (!boot || !el.clientWidth) return; boot.male(lage(ist)); x1.putImageData(i1, 0, 0); x2.putImageData(i2, 0, 0); };
    /** Was seit dem letzten Blick passiert ist, läuft im Zeitraffer ab. */
    const aufholen = () => { const q = akt.current, a = letzter(q.start.toISOString()); if (!ruhig && q.blick == null && q.h - a > 0.4 && q.h < CAP + 4) spul = { a, b: q.h, t: performance.now(), ms: Math.min(4800, 1500 + 240 * (q.h - a)), film: false }; else ist = q.blick ?? q.h; };
    const lauf_ = (t: number) => {
      raf = requestAnimationFrame(lauf_); if (!sicht || document.hidden || akt.current.pause) { if (spul) spul.t = t; return; } // der Zeitraffer wartet, bis jemand hinsieht
      const q = akt.current, soll = q.blick ?? q.h, weg = Math.abs(soll - ist) > 0.004 && !spul, takt = spul || weg || (q.ding ? fokus?.k !== 1 || fokus.d !== q.ding : fokus) ? 33 : 83; if (t - letzt < takt - 5) return; const dt = Math.min(0.2, (t - letzt) / 1000); letzt = t; blende(dt);
      if ((q.film ?? 0) !== film) { film = q.film ?? 0; spul = { a: 0, b: q.ziel + 0.05, t, ms: 15000, film: true }; }
      if (spul) {
        const f = Math.min(1, (t - spul.t) / spul.ms), e = spul.film ? f : f * f * (3 - 2 * f); ist = spul.a + (spul.b - spul.a) * e; q.onSpult?.(ist);
        if (f >= 1) { const { a, film: war } = spul; spul = null; q.onSpult?.(null); if (!war) { merke(q.start.toISOString(), q.h); const l = neuAn(a, q.h); if (l.length) q.onNeu?.(l); } }
      } else if (weg) ist = Math.abs(soll - ist) < 0.02 ? soll : ist + (soll - ist) * (1 - Math.exp(-dt * (q.blick == null ? 5 : 14))); else ist = soll;
      if (!spul && q.blick == null && t - gemerkt > 20_000) { gemerkt = t; merke(q.start.toISOString(), q.h); }
      zeichne();
    };
    stoss.current = () => { if (ruhig) { ist = akt.current.blick ?? akt.current.h; blende(9); zeichne(); } };
    masse(); aufholen(); if (spul) ist = (spul as { a: number }).a; zeichne(); if (!ruhig) raf = requestAnimationFrame(lauf_);
    const io = new IntersectionObserver((e) => { sicht = e[e.length - 1]!.isIntersecting; }, { rootMargin: gross ? '0px' : '0px 0px -110px 0px' }), ro = new ResizeObserver(() => { masse(); zeichne(); }), da = () => { if (!document.hidden) aufholen(); }; io.observe(el); ro.observe(el); document.addEventListener('visibilitychange', da);
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', da); };
  }, [p.start.getTime(), gross]);
  useEffect(() => stoss.current());
  return <div class="meer" ref={box} aria-hidden="true"><canvas class="hinten" /><canvas class="vorn" /></div>;
}

const huell = (start: Date, h: number) => seegang(new Date(start.getTime() + h * STD), h, state.value.plan.eatFrom);

/** Der Streifen auf "Heute": das Boot, wie es gerade fährt, dazu zwei, drei Wörter. */
export function Streifen({ start, ziel, h, pause, go: auf }: { start: Date; ziel: number; h: number; pause?: boolean; go: () => void }) {
  const a = ansage(h, ziel, huell(start, h)), [neu, setNeu] = useState<string | null>(null), [unterwegs, setUnterwegs] = useState<string | null>(null), t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined); useEffect(() => () => clearTimeout(t.current), []);
  const melde = (l: number[]) => { setNeu(LATERNEN[l[l.length - 1]!]!); clearTimeout(t.current); t.current = setTimeout(() => setNeu(null), 6000); };
  return <button type="button" class="streifen" onClick={auf} aria-label={`${a.titel}. ${a.text} Überfahrt öffnen`}><Meer start={start} ziel={ziel} h={h} pause={pause} onNeu={melde} onSpult={(x) => setUnterwegs(x == null ? null : ansage(x, ziel, huell(start, x)).titel)} /><span class={neu && !unterwegs ? 'ab-jetzt' : undefined} key={(!unterwegs && neu) || 'x'}>{unterwegs ?? (neu ? `Ab jetzt: ${neu}` : a.titel)}</span></button>;
}

/** Eine Laterne wie die im Bild, Punkt für Punkt. */
const Laterne = () => <svg viewBox="0 0 5 7" width="20" height="28" shape-rendering="crispEdges" aria-hidden="true"><path class="eisen" d="M2 0h1v1H2zM1 1h3v1H1zM1 5h3v1H1zM2 6h1v1H2z" /><path class="glas" d="M1 2h3v3H1z" /><path class="kern" d="M2 3h1v1H2z" /></svg>;

/** Die große Ansicht im Blatt. Ziehen geht durch die Stunden, Antippen erklärt, nach ein paar Sekunden ist wieder jetzt. */
export function Ueberfahrt({ start, ziel, h, mehr }: { start: Date; ziel: number; h: number; mehr: () => void }) {
  const [blick, setBlick] = useState<number | null>(null), [ding, setDing] = useState<Ding | null>(null), [film, setFilm] = useState(0), [spult, setSpult] = useState<number | null>(null), [neu, setNeu] = useState<number[]>([]), greif = useRef<{ was: ((x: number, y: number) => Ding | null) | null }>({ was: null }), zug = useRef<{ x: number; y: number; h: number; an: boolean; t: number; unten: boolean } | null>(null), t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(t.current), []);
  const zeig = spult ?? blick ?? h, max = Math.min(CAP, Math.max(ziel, 1)) + 0.05, spaeter = () => { clearTimeout(t.current); t.current = setTimeout(() => { if (!zug.current) setBlick(null); }, 5000); }, uhr = (x: number) => clock(start.getTime() + x * STD), geh = (x: number) => { setDing(null); setBlick(Math.max(0, Math.min(max, x))); };
  // Auf der Route unten zeigt der Finger genau die Stelle, im Bild darüber schiebt er von jetzt aus
  const stelle = (e: PointerEvent) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); return ((e.clientX - r.left - 30) / (r.width - 60)) * max; };
  const finger = {
    onPointerDown: (e: PointerEvent) => { if (spult != null) return; const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); zug.current = { x: e.clientX, y: e.clientY, h: blick ?? h, an: false, t: performance.now(), unten: e.clientY > r.bottom - 52 }; },
    onPointerMove: (e: PointerEvent) => { const z = zug.current; if (!z) return; const dx = e.clientX - z.x; if (!z.an && Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(e.clientY - z.y)) { z.an = true; z.x = e.clientX; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } else if (z.an) geh(z.unten ? stelle(e) : z.h + (dx / (e.currentTarget as HTMLElement).clientWidth) * max * 1.1); },
    onPointerUp: (e: PointerEvent) => { const z = zug.current; zug.current = null; if (!z) return; if (z.an) return spaeter(); if (z.unten) { geh(stelle(e)); return spaeter(); } if (performance.now() - z.t < 600) { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(), d = greif.current.was?.(e.clientX - r.left, e.clientY - r.top) ?? null; setDing(d === ding ? null : d); setNeu([]); if (blick != null) spaeter(); } },
    onPointerCancel: () => { zug.current = null; if (blick != null) spaeter(); },
  };
  const an = laternen(Math.min(zeig, CAP)), hu = huell(start, zeig), a = ding ? erklaere(ding, zeig, hu) : ansage(zeig, ziel, hu), vorschau = Math.abs(zeig - h) > 0.05;
  return <>
    <div class="fahrt" {...finger}>
      <Meer gross start={start} ziel={ziel} h={h} blick={blick} film={film} onSpult={setSpult} onNeu={setNeu} greif={greif.current} ding={ding} />
      {vorschau && <p class="stunde" aria-hidden="true"><b>{fmtDur(zeig * 60)}</b> {uhr(zeig)}</p>}
      <input type="range" min={0} max={max} step={0.25} value={zeig} aria-label="Durch die Stunden gehen" aria-valuetext={`${fmtDur(zeig * 60)}, ${uhr(zeig)}, ${a.titel}`} onInput={(e) => { geh(+e.currentTarget.value); spaeter(); }} />
    </div>
    <ul class="lampen">{LATERNEN.map((n, i) => { const d = `laterne${i}` as Ding, wie = i === 3 ? 'flackert' : an[i]! >= AN ? 'an' : 'aus'; return <li key={n}><button type="button" class={wie} aria-pressed={ding === d} aria-label={`${n}, ${wie}`} onClick={() => { setDing(ding === d ? null : d); setNeu([]); }}><Laterne />{n.replace(' ', '\n')}</button></li>; })}</ul>
    <div class="logbuch" aria-live="polite">
      <h3>{a.titel}</h3><p>{a.text}</p>
      {neu.length > 0 && !ding && !vorschau && <p class="neu-an">Ab jetzt: {neu.map((i) => LATERNEN[i]).join(' und ')}.</p>}
      <p class="leer"><button type="button" class="link" onClick={() => { setDing(null); setBlick(null); setFilm(film + 1); }}>Ganze Fahrt ansehen</button><button type="button" class="link" onClick={mehr}>Was ist belegt?</button></p>
    </div>
  </>;
}

/** Was davon gemessen ist, mit Quellen. Nur für den, der es wissen will. */
export function Belegt({ back }: { back: () => void }) {
  return <Sheet title="Was ist belegt?" voll>
    <p class="leer">Gemessen an Menschen, soweit es Messungen gibt. Das Boot rechnet mit Durchschnitten, nicht mit deinem Blut. Alle Übergänge sind fließend.</p>
    <ol class="stadien">{BELEGE.map((b) => <li key={b.titel}><h3>{b.titel}</h3><p class="wann">{b.wann}</p><p>{b.text}</p>
      <p class="quelle"><span>{b.sicher === 'offen' ? 'Beim Menschen offen' : b.sicher === 'gemessen' ? 'Gemessen' : 'Gut belegt'}</span>{b.quellen.map((q) => <button type="button" class="link" key={q.url} onClick={() => go(q.url)}>{q.t}</button>)}</p></li>)}</ol>
    <Btn onClick={back}>Zurück</Btn>
  </Sheet>;
}
