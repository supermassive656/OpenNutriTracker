// Das Fastenbild im Blatt, der kleine Zeiger auf "Heute" und die Liste, was wann passiert.
import { useEffect, useRef, useState } from 'preact/hooks';
import { CAP, FACTS, nextText, nowText, pointer, tileText } from '../core/stages';
import type { TileId } from '../core/stages';
import { MIN, clock } from '../core/time';
import { nowDate } from '../app/store';
import { FONTS, HIGH, STRIP, U, draw, drawStrip, drawTile, tiles } from './acht';
import { Btn, Sheet } from './kit';
import { go } from './stellen';

type Paint = (c: CanvasRenderingContext2D, w: number, dpr: number, k: number) => void;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Leinwand in echten Gerätepixeln. Zeichnet in ruhigem Takt und nur, solange man hinsieht. */
export function Leinwand({ high, ms, paint, wide }: { high: number; ms: number; paint: Paint; wide?: number }) {
  const ref = useRef<HTMLCanvasElement>(null), job = useRef(paint), again = useRef<() => void>(() => undefined);
  job.current = paint;
  useEffect(() => {
    const el = ref.current!, c = el.getContext('2d')!, t0 = performance.now(), quiet = still(); let on = true;
    const go = () => {
      const w = el.clientWidth, d = Math.min(4, devicePixelRatio || 1); if (!on || !w) return;
      const W = Math.round(w * d), H = Math.round(high * U * d); if (el.width !== W || el.height !== H) { el.width = W; el.height = H; }
      job.current(c, w / U, d, quiet ? 96 : 96 + Math.floor((performance.now() - t0) / 125));
    };
    again.current = go; go();
    void Promise.all(FONTS.map((f) => document.fonts.load(f))).then(go, go);
    const i = quiet ? 0 : setInterval(() => { if (!document.hidden) go(); }, ms), o = new ResizeObserver(go); o.observe(el);
    return () => { on = false; clearInterval(i); o.disconnect(); };
  }, []);
  useEffect(() => again.current());
  return <canvas ref={ref} style={{ height: `${high * U}px`, ...(wide ? { width: `${wide}px` } : {}) }} aria-hidden="true" />;
}

/** Der Körper aus Kacheln. Mit dem Finger über den Balken geht es durch die Stunden, ein Tipp auf ein Feld erklärt es. */
export function Koerper({ start, goal, h, mehr }: { start: Date; goal: number; h: number; mehr: () => void }) {
  const [peek, setPeek] = useState<number | null>(null), [sel, setSel] = useState<TileId | null>(null), hold = useRef(false), t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const back = () => { clearTimeout(t.current); t.current = setTimeout(() => { if (!hold.current) setPeek(null); }, 6000); }; // Zeit genug, den Text zu lesen
  useEffect(() => () => clearTimeout(t.current), []);
  const x = peek ?? h, at = (v: number) => clock(start.getTime() + v * 60 * MIN), tap = (e: MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect(), px = (e.clientX - r.left) / U, py = (e.clientY - r.top) / U;
    const hit = tiles(r.width / U).find((q) => px >= q.x - 1.5 && px < q.x + 31.5 && py >= q.y - 1.5 && py < q.y + 31.5)?.id ?? null; setSel(hit === sel ? null : hit); if (peek != null) back();
  };
  return <>
    <div class="acht" onClick={tap}>
      <Leinwand high={HIGH} ms={125} paint={(c, w, d, k) => draw(c, w, d, { h: x, goal, end: at(goal), frame: k, peek: peek != null, sel })} />
      <input type="range" min={0} max={CAP} step={0.25} value={Math.min(CAP, x)} aria-label="Durch die Stunden gehen" aria-valuetext={`Stunde ${Math.floor(x)}, ${at(x)}`} onClick={(e) => e.stopPropagation()}
        onPointerDown={() => { hold.current = true; }} onPointerUp={() => { hold.current = false; back(); }} onPointerCancel={() => { hold.current = false; back(); }} onInput={(e) => { setSel(null); setPeek(+e.currentTarget.value); back(); }} />
    </div>
    <div class="stadium" aria-live="polite">
      {sel ? <p>{tileText(sel, x)}</p> : <p>{nowText(x)}</p>}
      <p class="leer">{peek != null ? `Vorschau: Stunde ${String(peek).replace('.25', '¼').replace('.5', '½').replace('.75', '¾')}, das ist um ${at(peek)}.` : sel ? 'Noch einmal tippen: zurück.' : <>{nextText(start, h, goal)} <button type="button" class="link" onClick={mehr}>Was wann passiert</button></>}</p>
    </div>
  </>;
}

/** Die Stationen in einer Reihe, die aktuelle leuchtet. */
export function Zeiger({ h, goal, go }: { h: number; goal: number; go: () => void }) {
  const p = pointer(h, goal);
  return <button type="button" class="zeiger" onClick={go} aria-label={`${p.now}, ${p.next}. Fastenbild öffnen`}>
    <span class="acht"><Leinwand high={STRIP} ms={1000} paint={(c, w, d, k) => drawStrip(c, w, d, h, Math.floor(k / 2))} /></span>
    <span class="danach"><b>{p.now}</b><span>{p.next}</span></span>
  </button>;
}

/** Was wann passiert, mit Uhrzeiten für diesen Lauf und den Quellen. */
export function Stadien({ start, back }: { start: Date; back: () => void }) {
  const h = (nowDate().getTime() - start.getTime()) / MIN / 60, at = (v: number) => clock(start.getTime() + v * 60 * MIN);
  return <Sheet title="Was wann passiert" voll>
    <p class="leer">Gemessen an Menschen, soweit es Messungen gibt. Die Übergänge sind fließend und von Mensch zu Mensch verschieden.</p>
    <ol class="stadien">{FACTS.map((f) => <li key={f.title} class={h >= f.from && f.to != null && h < f.to ? 'jetzt-hier' : undefined}>
      <Leinwand high={22} wide={44} ms={60_000} paint={(c, _w, d) => drawTile(c, d, f.tile)} />
      <div><h3>{f.title}</h3><p class="wann">{f.when}{f.sure !== 'offen' && `, bei dir ${f.to == null ? `ab ${at(f.from)}` : `${at(f.from)} bis ${at(f.to)}`}`}</p><p>{f.text}</p>
        <p class="quelle"><span>{f.sure === 'offen' ? 'Beim Menschen offen' : f.sure === 'gemessen' ? 'Gemessen' : 'Gut belegt'}</span>{f.src.map((s) => <button type="button" class="link" key={s.url} onClick={() => go(s.url)}>{s.t}</button>)}</p></div>
    </li>)}</ol>
    <Btn onClick={back}>Zurück</Btn>
  </Sheet>;
}
