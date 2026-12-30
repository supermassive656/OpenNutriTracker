// Das Haus als Foto: hält die Leinwand am Laufen, lädt das passende Bild nach, lässt neue Fenster
// nacheinander angehen und nimmt sich zurück, wenn niemand hinsieht oder das Handy nicht mitkommt.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Stimmung } from '../core/stimmung';
import type { Blick, Zustand } from './bild';
import { Maler } from './bild';
import { album, albumFehler } from '../app/store';
import { wahl } from '../core/jahr';
import type { Wahl } from '../core/jahr';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const BREIT = 419;

export interface FotoProps { an: number; ab?: number; st: Stimmung; mond: Zustand['mond']; wach: number; tag: Date; pause?: boolean; blick?: Partial<Blick>; label: string }

export function Foto(p: FotoProps) {
  const ref = useRef<HTMLCanvasElement>(null), akt = useRef(p), stoss = useRef<(() => void) | null>(null), [da, setDa] = useState(false), al = album.value;
  akt.current = p;
  useEffect(() => {
    if (!al) return; const c = ref.current!, pk = al.paket, t0 = performance.now(), ruhig = still();
    let lebt = true, m: Maler | null = null, raf = 0, letzt = 0, sicht = true, an = akt.current.ab ?? akt.current.an, schritt = 0, k = Math.min(2.2, devicePixelRatio || 1), takt = 42, mittel = 42, zaehl = 0, laedt = false, zeigt: Wahl | null = null;
    const kaputt = (e: unknown) => { if (lebt) albumFehler(e); };
    /** Was jetzt zu sehen sein soll. Fehlt noch ein Bild, bleibt das bisherige stehen, bis es geladen ist. */
    const waehle = (): Wahl | null => {
      const q = akt.current, w = wahl(pk.platten, pk.jahr, q.tag, q.st.elev); if (m!.bereit(w)) { zeigt = w; return w; }
      if (!laedt) {
        laedt = true; const namen = [...new Set([w.a.datei, w.a.maske, w.b.datei, w.b.maske, pk.laternenlicht])];
        void Promise.all(namen.filter((n) => !m!.hat(n)).map(async (n) => { const b = await al.bild(n); if (lebt && m) m.lege(n, b); b.close(); })).then(() => { laedt = false; if (!lebt || !m) return; zeichne(); const z = zeigt; if (z) m.nur([z.a.datei, z.a.maske, z.b.datei, z.b.maske, pk.laternenlicht]); setDa(true); }).catch(kaputt);
      }
      return zeigt && m!.bereit(zeigt) ? zeigt : null;
    };
    const zeichne = () => {
      if (!m || !c.clientWidth) return; const w = waehle(); if (!w) return;
      const q = akt.current, W = Math.round(c.clientWidth * k), H = Math.round(c.clientHeight * k); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      m.zeichne({ an, st: q.st, mond: q.mond, wach: q.wach, wahl: w, zeit: 30 + (performance.now() - t0) / 1000 }, { x: pk.blick.x, oben: pk.blick.oben, b: pk.blick.b, ...q.blick });
    };
    stoss.current = () => { if (ruhig || akt.current.pause) { an = akt.current.an; zeichne(); } };
    const lauf = (t: number) => {
      raf = requestAnimationFrame(lauf); if (!sicht || document.hidden || akt.current.pause || t - letzt < takt - 4) return;
      const dt = t - letzt; letzt = t; if (dt < 400) { mittel += (dt - mittel) * 0.06; if (++zaehl > 40 && mittel > takt * 1.7) { zaehl = 0; if (k > 1.05) k = Math.max(1, k * 0.75); else takt = Math.min(160, takt * 1.6); mittel = takt; } }
      const ziel = akt.current.an; if (an !== ziel && t > schritt) { an = ziel < an ? ziel : an + Math.max(1, Math.round((ziel - an) / 14)); schritt = t + 110; }
      zeichne();
    };
    const los = () => { try { m = new Maler(c, pk); laedt = false; zeigt = null; zeichne(); if (!ruhig) { cancelAnimationFrame(raf); raf = requestAnimationFrame(lauf); } } catch (e) { kaputt(e); } };
    const weg = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); m = null; };
    c.addEventListener('webglcontextlost', weg); c.addEventListener('webglcontextrestored', los); los();
    const io = new IntersectionObserver((e) => { sicht = e[e.length - 1]!.isIntersecting; }), ro = new ResizeObserver(() => zeichne()); io.observe(c); ro.observe(c);
    return () => { lebt = false; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); c.removeEventListener('webglcontextlost', weg); c.removeEventListener('webglcontextrestored', los); m?.frei(); stoss.current = null; };
  }, [al]);
  useEffect(() => stoss.current?.());
  return <canvas ref={ref} class={`foto${da ? ' da' : ''}`} style={{ aspectRatio: `${BREIT} / ${al?.paket.blick.hoch ?? 548}` }} role="img" aria-label={p.label} />;
}
