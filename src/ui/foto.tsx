// Das Haus als Foto: hält die Leinwand am Laufen, lädt das passende Bild nach, lässt neue Fenster
// nacheinander angehen und nimmt sich zurück, wenn niemand hinsieht oder das Handy nicht mitkommt.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Stimmung } from '../core/stimmung';
import type { Blick, Zustand } from './bild';
import { Maler } from './bild';
import { album, albumFehler } from '../app/store';
import { lies } from '../core/sterne';
import type { Sterne } from '../core/sterne';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const BREIT = 419;
/** Die Sterne liegen der App bei. Ohne sie bleibt die Nacht einfach sternenlos. */
let karte: Promise<Sterne | null> | null = null;
const sterne = () => (karte ??= fetch('sterne.bin').then(async (r) => (r.ok ? lies(await r.arrayBuffer()) : null)).catch(() => null));

export interface FotoProps { an: number; ab?: number; st: Stimmung; mond: Zustand['mond']; wach: number; tag: Date; pause?: boolean; blick?: Partial<Blick>; /** Zählt kleine Siege: Bei jedem neuen läuft Licht durch die Fenster. */ sieg?: number; label: string }

export function Foto(p: FotoProps) {
  const ref = useRef<HTMLCanvasElement>(null), akt = useRef(p), stoss = useRef<(() => void) | null>(null), [da, setDa] = useState(false), al = album.value;
  akt.current = p;
  useEffect(() => {
    if (!al) return; const c = ref.current!, pk = al.paket, t0 = performance.now(), ruhig = still();
    let lebt = true, m: Maler | null = null, raf = 0, letzt = 0, sicht = true, an = akt.current.ab ?? akt.current.an, schritt = 0, k = Math.min(2.2, devicePixelRatio || 1), takt = 42, mittel = 42, zaehl = 0, laedt = false, geprueft = false, zeigt: Stimmung | null = null, siege = akt.current.sieg ?? 0, welle = -1e9;
    const kaputt = (e: unknown) => { if (lebt) albumFehler(e); };
    /** Was jetzt zu sehen sein soll. Fehlt noch ein Bild, bleibt das bisherige stehen, bis es geladen ist. */
    const waehle = (): Stimmung | null => {
      const st = akt.current.st; if (m!.bereit(st.wahl)) { zeigt = st; return st; }
      if (!laedt) {
        laedt = true;
        void Promise.all(m!.dateien(st.wahl).filter((n) => !m!.hat(n)).map(async (n) => { const b = await al.bild(n); if (lebt && m) m.lege(n, b); b.close(); }))
          .then(() => { laedt = false; if (!lebt || !m) return; const t1 = performance.now(); zeichne(); if (!zeigt) return; m.raeume(zeigt.wahl); setDa(true);
            if (!geprueft) { geprueft = true; m.fertig(); if (performance.now() - t1 > 600) { k = 1; takt = 2500; mittel = takt; } } // ohne Grafikchip nur alle paar Sekunden ein Bild
          }).catch(kaputt);
      }
      return zeigt && m!.bereit(zeigt.wahl) ? zeigt : null;
    };
    const zeichne = () => {
      if (!m || !c.clientWidth) return; const st = waehle(); if (!st) return;
      const q = akt.current, W = Math.round(c.clientWidth * k), H = Math.round(c.clientHeight * k); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      m.zeichne({ an, st, tag: q.tag, mond: q.mond, wach: q.wach, zeit: 30 + (performance.now() - t0) / 1000, ...(performance.now() - welle < 1700 ? { welle: (performance.now() - welle) / 1700 } : {}) }, { x: pk.blick.x, oben: pk.blick.oben, b: pk.blick.b, ...q.blick });
    };
    stoss.current = () => { if (ruhig || akt.current.pause) { an = akt.current.an; zeichne(); } };
    const lauf = (t: number) => {
      raf = requestAnimationFrame(lauf); if (!sicht || document.hidden || akt.current.pause || t - letzt < takt - 4) return;
      const dt = t - letzt; letzt = t; if (dt < 400) { mittel += (dt - mittel) * 0.06; if (++zaehl > 40 && mittel > takt * 1.7) { zaehl = 0; if (k > 1.05) k = Math.max(1, k * 0.75); else takt = Math.min(160, takt * 1.6); mittel = takt; } }
      if ((akt.current.sieg ?? 0) !== siege) { siege = akt.current.sieg ?? 0; welle = t; }
      const ziel = akt.current.an; if (an !== ziel && t > schritt) { an = ziel < an ? ziel : an + Math.max(1, Math.round((ziel - an) / 14)); schritt = t + 110; }
      zeichne();
    };
    const los = () => { try { m = new Maler(c, pk); const neu = m; void sterne().then((x) => { if (x && lebt && m === neu) { m.sterne(x); if (ruhig) zeichne(); } }).catch(kaputt); laedt = false; zeigt = null; zeichne(); if (!ruhig) { cancelAnimationFrame(raf); raf = requestAnimationFrame(lauf); } } catch (e) { kaputt(e); } };
    const weg = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); m = null; };
    c.addEventListener('webglcontextlost', weg); c.addEventListener('webglcontextrestored', los); los();
    const io = new IntersectionObserver((e) => { sicht = e[e.length - 1]!.isIntersecting; }), ro = new ResizeObserver(() => zeichne()); io.observe(c); ro.observe(c);
    return () => { lebt = false; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); c.removeEventListener('webglcontextlost', weg); c.removeEventListener('webglcontextrestored', los); m?.frei(); stoss.current = null; };
  }, [al]);
  useEffect(() => stoss.current?.());
  return <canvas ref={ref} class={`foto${da ? ' da' : ''}`} style={{ aspectRatio: `${BREIT} / ${al?.paket.blick.hoch ?? 548}` }} role="img" aria-label={p.label} />;
}
