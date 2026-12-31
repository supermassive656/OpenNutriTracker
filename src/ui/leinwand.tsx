import { useEffect, useRef } from 'preact/hooks';
import { FONTS, U } from './acht';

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
