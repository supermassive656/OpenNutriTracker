// Das Haus als Foto: hält die Leinwand am Laufen, lässt neue Fenster nacheinander angehen
// und nimmt sich zurück, wenn niemand hinsieht oder das Handy nicht mitkommt.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Stimmung } from '../core/stimmung';
import type { Blick, Zustand } from './bild';
import { Maler } from './bild';
import { album, albumFehler } from '../app/store';
import { jahreszeit } from '../core/jahr';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const BREIT = 419, HOCH = 548; // Maß der Bühne auf "Heute"

export interface FotoProps { an: number; ab?: number; st: Stimmung; mond: Zustand['mond']; wach: number; tag: Date; pause?: boolean; blick?: Partial<Blick>; label: string }

export function Foto(p: FotoProps) {
  const ref = useRef<HTMLCanvasElement>(null), akt = useRef(p), mal = useRef<(() => void) | null>(null), [da, setDa] = useState(false), al = album.value;
  akt.current = p; const js = al ? jahreszeit(al.paket.jahr, p.tag) : null, a = js?.a ?? '', b = js && js.mix > 0 ? js.b : a;
  useEffect(() => {
    if (!al) return; const c = ref.current!; let lebt = true, m: Maler | null = null, raf = 0, letzt = 0, sicht = true, an = akt.current.ab ?? akt.current.an, schritt = 0, k = Math.min(2.2, devicePixelRatio || 1), takt = 42, mittel = 42, zaehl = 0; const t0 = performance.now(), ruhig = still();
    const zeichne = () => {
      if (!m || !c.clientWidth) return; const q = akt.current, w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const bl = al.paket.blick, z: Zustand = { an, st: q.st, mond: q.mond, wach: q.wach, mix: jahreszeit(al.paket.jahr, q.tag).mix, zeit: 30 + (performance.now() - t0) / 1000 };
      m.zeichne(z, { x: bl.x, oben: bl.oben, b: bl.b, ...q.blick });
    };
    mal.current = () => { if (ruhig || akt.current.pause) { an = akt.current.an; zeichne(); } };
    const lauf = (t: number) => {
      raf = requestAnimationFrame(lauf); if (!sicht || document.hidden || akt.current.pause || t - letzt < takt - 4) return;
      const dt = t - letzt; letzt = t; if (dt < 400) { mittel += (dt - mittel) * 0.06; if (++zaehl > 40 && mittel > takt * 1.7) { zaehl = 0; if (k > 1.05) k = Math.max(1, k * 0.75); else takt = Math.min(160, takt * 1.6); mittel = takt; } }
      const ziel = akt.current.an; if (an !== ziel && t > schritt) { an = ziel < an ? ziel : an + Math.max(1, Math.round((ziel - an) / 14)); schritt = t + 110; }
      zeichne();
    };
    const lade = async () => {
      try {
        const von = (id: string) => al.paket.platten.find((x) => x.id === id) ?? al.paket.platten[0]!, A = von(a), B = von(b), zwei = A.id !== B.id;
        const [a1, a2, l, b1, b2] = await Promise.all([al.bild(A.datei), al.bild(A.maske), al.bild(al.paket.laternenlicht), zwei ? al.bild(B.datei) : null, zwei ? al.bild(B.maske) : null]);
        if (!lebt) return; m = new Maler(c, al.paket, { eins: { platte: a1, maske: a2, himmel: A.himmel }, ...(zwei ? { zwei: { platte: b1!, maske: b2!, himmel: B.himmel } } : {}), laternen: l }); [a1, a2, l, b1, b2].forEach((x) => x?.close());
        zeichne(); setDa(true); if (!ruhig) { cancelAnimationFrame(raf); raf = requestAnimationFrame(lauf); }
      } catch (e) { if (lebt) albumFehler(e); }
    };
    const weg = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); m = null; }, wieder = () => void lade();
    c.addEventListener('webglcontextlost', weg); c.addEventListener('webglcontextrestored', wieder); void lade();
    const io = new IntersectionObserver((e) => { sicht = e[e.length - 1]!.isIntersecting; }), ro = new ResizeObserver(() => zeichne()); io.observe(c); ro.observe(c);
    return () => { lebt = false; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); c.removeEventListener('webglcontextlost', weg); c.removeEventListener('webglcontextrestored', wieder); m?.frei(); mal.current = null; };
  }, [al, a, b]);
  useEffect(() => mal.current?.());
  return <canvas ref={ref} class={`foto${da ? ' da' : ''}`} style={{ aspectRatio: `${BREIT} / ${HOCH}` }} role="img" aria-label={p.label} />;
}
